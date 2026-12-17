import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { applyTheme, loadSettings, saveSettings, type AppSettings } from '../lib/settings'
import { load, save } from '../lib/storage'
import type { ExtensionStatus, Post, RadarConfig, SharedInput, Status } from '../types'
import { SampleSource } from './sample'
import { SheetSource } from './sheet'
import { DEFAULT_CONFIG, RadarError, type DataSource } from './source'

export interface Toast {
  id: number
  text: string
  tone: 'ok' | 'error'
  undo?: () => void
}

interface Store {
  settings: AppSettings
  updateSettings: (patch: Partial<AppSettings>) => void
  source: DataSource | null
  sourceError: string | null
  posts: Post[]
  loading: boolean
  loadError: string | null
  /** When the list shown is a saved copy because the Sheet could not be reached. */
  cachedAt: string | null
  config: RadarConfig
  ext: ExtensionStatus | null
  refresh: () => Promise<void>
  refreshStatus: () => Promise<void>
  setStatus: (post_id: string, status: Status, opts?: { undo?: boolean }) => Promise<void>
  setNotes: (post_id: string, notes: string) => Promise<void>
  addShared: (input: SharedInput) => Promise<{ post: Post; created: boolean }>
  saveConfig: (c: RadarConfig) => Promise<void>
  toasts: Toast[]
  toast: (t: Omit<Toast, 'id'>) => void
  dismissToast: (id: number) => void
  /** Builds a fresh data source, e.g. after sample data was reset. */
  reloadSource: () => void
}

const Ctx = createContext<Store | null>(null)

const CACHE_KEY = 'sheet.cache.v1'

export function makeSource(s: AppSettings): DataSource {
  if (s.mode === 'sheet') return new SheetSource(s.scriptUrl, s.token)
  return new SampleSource()
}

function errText(e: unknown): string {
  if (e instanceof RadarError) return e.message
  if (e instanceof Error) return e.message
  return 'Something went wrong.'
}

const STATUS_DONE: Partial<Record<Status, string>> = {
  kept: 'Kept, moved to Pipeline',
  archived: 'Archived',
  applied: 'Marked as applied',
  interview: 'Moved to Interview',
  offer: 'Moved to Offer',
  rejected: 'Marked as rejected',
  inbox: 'Back in the Inbox',
}

export function StoreProvider({ children, initialSource }: { children: ReactNode; initialSource?: DataSource }) {
  const [settings, setSettings] = useState<AppSettings>(loadSettings)
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [cachedAt, setCachedAt] = useState<string | null>(null)
  const [config, setConfig] = useState<RadarConfig>(DEFAULT_CONFIG)
  const [ext, setExt] = useState<ExtensionStatus | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastId = useRef(0)
  const [gen, setGen] = useState(0)
  const reloadSource = useCallback(() => setGen((g) => g + 1), [])
  const postsRef = useRef<Post[]>([])
  postsRef.current = posts

  const { source, sourceError } = useMemo(() => {
    if (initialSource) return { source: initialSource, sourceError: null }
    try {
      return { source: makeSource(settings), sourceError: null }
    } catch (e) {
      return { source: null, sourceError: errText(e) }
    }
    // Recreate only when what defines the source changes, not on theme switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSource, settings.mode, settings.scriptUrl, settings.token, gen])

  useEffect(() => applyTheme(settings.theme), [settings.theme])

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch }
      saveSettings(next)
      return next
    })
  }, [])

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++toastId.current
    setToasts((ts) => [...ts.slice(-2), { ...t, id }])
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), t.undo ? 6000 : 3500)
  }, [])
  const dismissToast = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), [])

  const refresh = useCallback(async () => {
    if (!source) {
      setPosts([])
      setLoading(false)
      setLoadError(sourceError)
      return
    }
    setLoading(true)
    try {
      const list = await source.listPosts()
      setPosts(list)
      setLoadError(null)
      setCachedAt(null)
      if (source.kind === 'sheet') save(CACHE_KEY, { at: new Date().toISOString(), posts: list })
    } catch (e) {
      const cache = source.kind === 'sheet' ? load<{ at: string; posts: Post[] } | null>(CACHE_KEY, null) : null
      if (cache && Array.isArray(cache.posts)) {
        setPosts(cache.posts)
        setCachedAt(cache.at)
      }
      setLoadError(errText(e))
    } finally {
      setLoading(false)
    }
  }, [source, sourceError])

  const refreshStatus = useCallback(async () => {
    if (!source) return setExt(null)
    try {
      setExt(await source.getStatus())
    } catch {
      setExt((prev) => (prev ? { ...prev, state: prev.state === 'paused' ? 'paused' : 'unknown' } : { state: 'unknown', alert: null, last_session_at: null, last_posts_read: null, last_posts_sent: null, checked_at: new Date().toISOString() }))
    }
  }, [source])

  useEffect(() => {
    void refresh()
    void refreshStatus()
    if (source) source.getConfig().then(setConfig, () => setConfig(DEFAULT_CONFIG))
  }, [source, refresh, refreshStatus])

  // Keep the extension status fresh while the app is open, and reload posts
  // when the app comes back to the foreground (phone unlock, tab switch).
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void refreshStatus()
    }, 60000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshStatus()
        void refresh()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh, refreshStatus])

  const patchLocal = (post_id: string, patch: Partial<Post>) =>
    setPosts((ps) => ps.map((p) => (p.post_id === post_id ? { ...p, ...patch } : p)))

  const setStatus = useCallback<Store['setStatus']>(
    async (post_id, status, opts) => {
      const before = postsRef.current.find((p) => p.post_id === post_id)
      if (!source || !before || before.status === status) return
      const prev = { status: before.status, status_at: before.status_at }
      patchLocal(post_id, { status, status_at: new Date().toISOString() })
      try {
        await source.updatePost(post_id, { status })
        toast({
          text: STATUS_DONE[status] ?? 'Saved',
          tone: 'ok',
          undo: opts?.undo === false ? undefined : () => void setStatusRef.current(post_id, prev.status, { undo: false }),
        })
      } catch (e) {
        patchLocal(post_id, prev)
        toast({ text: `Not saved: ${errText(e)}`, tone: 'error' })
      }
    },
    [source, toast],
  )
  const setStatusRef = useRef(setStatus)
  setStatusRef.current = setStatus

  const setNotes = useCallback<Store['setNotes']>(
    async (post_id, notes) => {
      const before = postsRef.current.find((p) => p.post_id === post_id)
      if (!source || !before || before.notes === notes) return
      patchLocal(post_id, { notes })
      try {
        await source.updatePost(post_id, { notes })
        toast({ text: 'Note saved', tone: 'ok' })
      } catch (e) {
        patchLocal(post_id, { notes: before.notes })
        toast({ text: `Note not saved: ${errText(e)}`, tone: 'error' })
      }
    },
    [source, toast],
  )

  const addShared = useCallback<Store['addShared']>(
    async (input) => {
      if (!source) throw new RadarError('not_configured', sourceError ?? 'Not connected.')
      const res = await source.addShared(input)
      setPosts((ps) => (res.created ? [res.post, ...ps.filter((p) => p.post_id !== res.post.post_id)] : ps.map((p) => (p.post_id === res.post.post_id ? res.post : p))))
      return res
    },
    [source, sourceError],
  )

  const saveConfig = useCallback<Store['saveConfig']>(
    async (c) => {
      if (!source) throw new RadarError('not_configured', sourceError ?? 'Not connected.')
      await source.setConfig(c)
      setConfig(c)
    },
    [source, sourceError],
  )

  const value: Store = {
    settings, updateSettings, source, sourceError, posts, loading, loadError, cachedAt, config, ext,
    refresh, refreshStatus, setStatus, setNotes, addShared, saveConfig, toasts, toast, dismissToast, reloadSource,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside StoreProvider')
  return s
}
