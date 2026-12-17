import { useCallback, useEffect, useMemo, useState } from 'react'
import { PostDetail, PostRow } from '../components/Post'
import { Button, Chip, Icon, Sheet } from '../components/ui'
import { useStore } from '../data/store'
import { postTitle } from '../lib/mapping'
import { useMinWidth } from '../lib/route'
import { ago } from '../lib/time'
import type { Post, Status } from '../types'

type Filter = 'all' | 'top' | 'email' | 'fr' | 'en' | 'shared'
type Sort = 'score' | 'new'

const FILTERS: { id: Filter; label: string; test: (p: Post) => boolean }[] = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'top', label: 'Score 80+', test: (p) => p.score >= 80 },
  { id: 'email', label: 'With email', test: (p) => !!p.contact_email },
  { id: 'fr', label: 'French', test: (p) => p.lang === 'fr' },
  { id: 'en', label: 'English', test: (p) => p.lang === 'en' },
  { id: 'shared', label: 'Shared from phone', test: (p) => p.source === 'share' },
]

const PAGE = 50

export function matches(p: Post, q: string): boolean {
  if (!q) return true
  const hay = `${p.text} ${p.author_name} ${p.author_headline} ${p.city} ${p.tags.join(' ')} ${p.contact_email}`.toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w))
}

export function LoadState({ onRetry }: { onRetry: () => void }) {
  const { loading, loadError, cachedAt, posts } = useStore()
  if (cachedAt) {
    return (
      <div className="border-b border-warn-line bg-warn-bg px-4 py-2 text-sm text-ink" role="status" data-testid="cached-banner">
        Could not reach your Sheet, so this is the copy saved {ago(cachedAt)}. Changes may not save.{' '}
        <button type="button" className="underline" onClick={onRetry}>
          Try again
        </button>
      </div>
    )
  }
  if (loadError && !posts.length && !loading) {
    return (
      <div className="m-4 flex flex-col gap-3 rounded-xl border border-danger-line bg-danger-bg p-5" role="alert" data-testid="load-error">
        <strong className="text-danger">Could not load your posts</strong>
        <span className="text-sm text-ink-2">{loadError}</span>
        <div className="flex gap-2">
          <Button variant="primary" onClick={onRetry}>
            {Icon.refresh} Try again
          </Button>
          <a href="#config" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-2 px-4 text-ink-2 no-underline">
            Check settings
          </a>
        </div>
      </div>
    )
  }
  return null
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading posts" data-testid="skeleton">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-3.5 border-b border-line px-4 py-4">
          <div className="h-11 w-11 flex-none animate-pulse rounded-full bg-panel-2" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-3 w-1/3 animate-pulse rounded bg-panel-2" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-panel-2" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function InboxView() {
  const { posts, loading, setStatus, refresh, loadError } = useStore()
  const wide = useMinWidth(1024)
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('score')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const inbox = useMemo(() => posts.filter((p) => p.status === 'inbox'), [posts])
  const list = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter)!.test
    const out = inbox.filter((p) => f(p) && matches(p, q))
    out.sort((a, b) => (sort === 'score' ? b.score - a.score || (b.captured_at ?? '').localeCompare(a.captured_at ?? '') : (b.captured_at ?? '').localeCompare(a.captured_at ?? '')))
    return out
  }, [inbox, filter, q, sort])
  const shown = list.slice(0, limit)

  useEffect(() => setLimit(PAGE), [filter, q, sort])

  // Keep a selection on desktop.
  const selected = list.find((p) => p.post_id === selectedId) ?? (wide ? list[0] : undefined)
  const idx = selected ? list.indexOf(selected) : -1

  const act = useCallback(
    (post: Post, s: Status) => {
      const i = list.indexOf(post)
      const next = list[i + 1] ?? list[i - 1]
      setSelectedId(next?.post_id ?? null)
      if (!wide) setSheetOpen(false)
      void setStatus(post.post_id, s, { undo: true })
    },
    [list, wide, setStatus],
  )

  // Keyboard: J/K move, G keep, A archive, O open (desktop only).
  useEffect(() => {
    if (!wide) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable) return
      const k = e.key.toLowerCase()
      if (k === 'j' || k === 'k') {
        const n = list[Math.max(0, Math.min(list.length - 1, idx + (k === 'j' ? 1 : -1)))]
        if (n) {
          setSelectedId(n.post_id)
          if (list.indexOf(n) >= limit) setLimit((l) => l + PAGE)
          document.querySelector(`[data-post-id="${CSS.escape(n.post_id)}"]`)?.scrollIntoView?.({ block: 'nearest' })
        }
        e.preventDefault()
      } else if (selected && k === 'g') {
        act(selected, 'kept')
        e.preventDefault()
      } else if (selected && k === 'a') {
        act(selected, 'archived')
        e.preventDefault()
      } else if (selected && k === 'o') {
        window.open(selected.url, '_blank', 'noopener')
        e.preventDefault()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [wide, list, idx, selected, act, limit])

  const empty = !loading && !loadError && inbox.length === 0
  const noMatch = !loading && inbox.length > 0 && list.length === 0

  const listPane = (
    <section className="flex min-h-0 flex-col lg:w-[440px] lg:flex-none lg:border-r lg:border-line" aria-label="Inbox posts">
      <div className="flex flex-col gap-3 border-b border-line px-4 pt-4 pb-3">
        <div className="flex items-baseline justify-between">
          <h1 className="m-0 font-head text-2xl font-bold">Inbox</h1>
          <span className="text-sm text-muted" data-testid="inbox-count">
            {list.length === inbox.length ? `${inbox.length} to sort` : `${list.length} of ${inbox.length}`}
          </span>
        </div>
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="inbox-search">
            Search posts
          </label>
          <input
            id="inbox-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search text, company, city…"
            className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-line-2 bg-panel px-3 text-ink placeholder:text-muted"
          />
          <label className="sr-only" htmlFor="inbox-sort">
            Sort
          </label>
          <select id="inbox-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="min-h-11 rounded-[10px] border border-line-2 bg-panel px-2 text-ink">
            <option value="score">Best match</option>
            <option value="new">Newest</option>
          </select>
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filters">
          {FILTERS.map((f) => (
            <Chip key={f.id} active={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </Chip>
          ))}
        </div>
      </div>
      <LoadState onRetry={() => void refresh()} />
      <div className="min-h-0 flex-1 overflow-y-auto" data-testid="inbox-list">
        {loading && !posts.length ? (
          <Skeleton />
        ) : empty ? (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center" data-testid="inbox-zero">
            <span className="font-head text-xl font-bold">Inbox zero</span>
            <span className="max-w-xs text-sm text-muted">Nothing left to sort. New posts arrive after the extension's next session, or share one from LinkedIn on your phone.</span>
          </div>
        ) : noMatch ? (
          <div className="px-6 py-12 text-center text-sm text-muted" data-testid="no-match">
            No post matches this search or filter.{' '}
            <button
              type="button"
              className="underline"
              onClick={() => {
                setQ('')
                setFilter('all')
              }}
            >
              Clear
            </button>
          </div>
        ) : (
          <>
            {shown.map((p) => (
              <PostRow
                key={p.post_id}
                post={p}
                selected={wide && selected?.post_id === p.post_id}
                onSelect={() => {
                  setSelectedId(p.post_id)
                  if (!wide) setSheetOpen(true)
                }}
              />
            ))}
            {list.length > shown.length && (
              <div className="p-4">
                <Button variant="soft" className="w-full justify-center" onClick={() => setLimit((l) => l + PAGE)}>
                  Show {Math.min(PAGE, list.length - shown.length)} more ({list.length - shown.length} left)
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )

  if (wide) {
    return (
      <div className="flex min-h-0 flex-1 lg:h-dvh">
        {listPane}
        <div className="min-w-0 flex-1 overflow-y-auto px-8 py-7">
          {selected ? (
            <div className="mx-auto max-w-3xl">
              <PostDetail post={selected} onAction={(s) => act(selected, s)} />
              <p className="mt-6 text-xs text-muted">
                Keys: <kbd>J</kbd> <kbd>K</kbd> move · <kbd>G</kbd> keep · <kbd>A</kbd> archive · <kbd>O</kbd> open
              </p>
            </div>
          ) : (
            !loading && <div className="pt-20 text-center text-muted">Pick a post on the left.</div>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      {listPane}
      <Sheet open={sheetOpen && !!selected} onClose={() => setSheetOpen(false)} label={selected ? postTitle(selected) : 'Post'}>
        {selected && (
          <div className="overflow-y-auto px-4 pt-2 pb-8">
            <PostDetail post={selected} onAction={(s) => act(selected, s)} onBack={() => setSheetOpen(false)} />
          </div>
        )}
      </Sheet>
    </>
  )
}
