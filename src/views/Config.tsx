import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ExtChip } from '../components/ExtStatus'
import { Button, Icon, Spinner } from '../components/ui'
import { SampleSource } from '../data/sample'
import { SheetSource } from '../data/sheet'
import { RadarError } from '../data/source'
import { useStore } from '../data/store'
import { validateScriptUrl, type Mode } from '../lib/settings'
import type { RadarConfig, ScoreDetail } from '../types'

function Section({ title, children, id }: { title: string; children: ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-2xl border border-line bg-panel p-4 lg:p-5">
      <h2 id={id} className="m-0 font-head text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** Editable list of words, one chip each. */
export function ChipEditor({ label, values, onChange, placeholder }: { label: string; values: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState('')
  const id = `chips-${label.replace(/\W+/g, '-').toLowerCase()}`
  const add = () => {
    const parts = draft
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    const next = [...values]
    for (const p of parts) if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p)
    onChange(next)
    setDraft('')
  }
  return (
    <div className="flex flex-col gap-2" data-testid={id}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label} <span className="font-normal text-muted">({values.length})</span>
      </label>
      <div className="flex flex-wrap gap-1.5">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-panel-2 py-0.5 pr-1 pl-2.5 text-sm">
            {v}
            <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Remove ${v}`} className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted">
              {Icon.close}
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          placeholder={placeholder ?? 'Add a word, then press Enter'}
          className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-line-2 bg-bg px-3 text-ink placeholder:text-muted"
        />
        <Button variant="soft" onClick={add} disabled={!draft.trim()}>
          Add
        </Button>
      </div>
    </div>
  )
}

const WEIGHT_LABEL: Record<keyof ScoreDetail, string> = {
  hiring: 'Hiring signal',
  skills: 'Your skills',
  city: 'City',
  fresh: 'Freshness',
  email: 'Contact email',
}

interface InstallEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}

function useInstallPrompt() {
  const [evt, setEvt] = useState<InstallEvent | null>(() => (window as unknown as { __radarInstall?: InstallEvent }).__radarInstall ?? null)
  const [installed, setInstalled] = useState(() => {
    try {
      return window.matchMedia?.('(display-mode: standalone)').matches ?? false
    } catch {
      return false
    }
  })
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault()
      setEvt(e as InstallEvent)
    }
    const done = () => setInstalled(true)
    window.addEventListener('beforeinstallprompt', on)
    window.addEventListener('appinstalled', done)
    return () => {
      window.removeEventListener('beforeinstallprompt', on)
      window.removeEventListener('appinstalled', done)
    }
  }, [])
  return { evt, installed, clear: () => setEvt(null) }
}

export function ConfigView() {
  const { settings, updateSettings, config, saveConfig, toast, reloadSource, refreshStatus, refresh, source } = useStore()

  // Connection form
  const [mode, setMode] = useState<Mode>(settings.mode)
  const [url, setUrl] = useState(settings.scriptUrl)
  const [token, setToken] = useState(settings.token)
  const [showToken, setShowToken] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const urlError = mode === 'sheet' && url ? validateScriptUrl(url) : null

  // Keywords form
  const [draft, setDraft] = useState<RadarConfig>(config)
  const [saving, setSaving] = useState(false)
  // When the saved keywords arrive or change, follow them, but never wipe edits
  // the user has already started (the Sheet can answer after they begin typing).
  const synced = useRef(config)
  useEffect(() => {
    const prev = synced.current
    synced.current = config
    setDraft((d) => (JSON.stringify(d) === JSON.stringify(prev) ? config : d))
  }, [config])
  const dirty = JSON.stringify(draft) !== JSON.stringify(config)

  const install = useInstallPrompt()

  const saveConnection = async () => {
    setTestMsg(null)
    if (mode === 'sample') {
      updateSettings({ mode: 'sample' })
      setTestMsg({ ok: true, text: 'Using sample data.' })
      return
    }
    const err = validateScriptUrl(url)
    if (err) return setTestMsg({ ok: false, text: err })
    if (!token.trim()) return setTestMsg({ ok: false, text: 'Paste the token that the setup() function wrote in your Sheet.' })
    setTesting(true)
    try {
      const probe = new SheetSource(url.trim(), token.trim())
      await probe.getConfig()
      updateSettings({ mode: 'sheet', scriptUrl: url.trim(), token: token.trim() })
      setTestMsg({ ok: true, text: 'Connected. Your Sheet answered and the token is right.' })
    } catch (e) {
      setTestMsg({ ok: false, text: e instanceof RadarError || e instanceof Error ? e.message : 'Could not connect.' })
    } finally {
      setTesting(false)
    }
  }

  const saveKeywords = async () => {
    setSaving(true)
    try {
      await saveConfig(draft)
      toast({ text: 'Keywords saved. The extension uses them from its next session.', tone: 'ok' })
    } catch (e) {
      toast({ text: `Not saved: ${e instanceof Error ? e.message : 'error'}`, tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const setList = (k: 'skills' | 'hiring_fr' | 'hiring_en' | 'cities' | 'search_queries') => (v: string[]) => setDraft((d) => ({ ...d, [k]: v }))

  const sampleTool = (fn: () => void, msg: string, reload = false) => () => {
    fn()
    if (reload) reloadSource()
    else void refreshStatus()
    toast({ text: msg, tone: 'ok' })
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-5 lg:px-8 lg:py-8">
      <h1 className="m-0 font-head text-2xl font-bold">Settings</h1>

      <Section title="Connection" id="conn-h">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Where posts come from">
          {(['sample', 'sheet'] as Mode[]).map((m) => (
            <label key={m} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border px-3 ${mode === m ? 'border-primary bg-selected' : 'border-line-2'}`}>
              <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="accent-[var(--primary)]" />
              {m === 'sample' ? 'Sample data' : 'My Google Sheet'}
            </label>
          ))}
        </div>
        {mode === 'sheet' && (
          <>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="script-url" className="text-sm font-semibold">
                Apps Script web app URL
              </label>
              <input
                id="script-url"
                inputMode="url"
                autoComplete="off"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/…/exec"
                aria-invalid={!!urlError}
                aria-describedby="script-url-help"
                className="min-h-11 rounded-[10px] border border-line-2 bg-bg px-3 font-mono text-sm text-ink placeholder:text-muted"
              />
              <span id="script-url-help" className={`text-xs ${urlError ? 'text-danger' : 'text-muted'}`}>
                {urlError ?? 'In Apps Script: Deploy, Manage deployments, copy the Web app URL that ends in /exec.'}
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="token" className="text-sm font-semibold">
                Token
              </label>
              <div className="flex gap-2">
                <input
                  id="token"
                  type={showToken ? 'text' : 'password'}
                  autoComplete="off"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-line-2 bg-bg px-3 font-mono text-sm text-ink"
                />
                <Button variant="soft" onClick={() => setShowToken((s) => !s)} ariaLabel={showToken ? 'Hide token' : 'Show token'}>
                  {showToken ? 'Hide' : 'Show'}
                </Button>
              </div>
              <span className="text-xs text-muted">Stays on this device only. It is never sent anywhere except your own Apps Script.</span>
            </div>
          </>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={() => void saveConnection()} disabled={testing}>
            {testing ? <Spinner label="Testing connection" /> : null}
            {mode === 'sheet' ? 'Test and save' : 'Use sample data'}
          </Button>
          {settings.mode === 'sheet' && source && (
            <Button variant="ghost" onClick={() => void refresh()}>
              {Icon.refresh} Reload posts
            </Button>
          )}
        </div>
        {testMsg && (
          <div role="status" data-testid="conn-msg" className={`rounded-[10px] border px-3 py-2 text-sm ${testMsg.ok ? 'border-good-line bg-good-bg text-ink' : 'border-danger-line bg-danger-bg text-ink'}`}>
            {testMsg.text}
          </div>
        )}
      </Section>

      <Section title="Extension" id="ext-h">
        <ExtChip />
        <p className="m-0 text-sm text-ink-2">
          When LinkedIn shows a captcha, a verification page or a warning, the extension stops at once, sends an alert to Chrome, Telegram and email, and this banner shows on every screen until you press Resume in the extension. Radar never tries to get past the check.
        </p>
        {settings.mode === 'sample' && (
          <div className="flex flex-col gap-2 rounded-xl border border-dashed border-line-2 p-3">
            <span className="text-xs font-semibold tracking-wide text-muted uppercase">Try it with sample data</span>
            <div className="flex flex-wrap gap-2">
              <Button variant="soft" onClick={sampleTool(() => SampleSource.simulateAlert('captcha'), 'Simulated a captcha pause')}>
                Simulate captcha pause
              </Button>
              <Button variant="soft" onClick={sampleTool(() => SampleSource.simulateAlert('checkpoint'), 'Simulated a verification page')}>
                Simulate verification page
              </Button>
              <Button variant="soft" onClick={sampleTool(() => SampleSource.clearAlert(), 'Extension resumed')}>
                Resume
              </Button>
              <Button variant="soft" onClick={sampleTool(() => SampleSource.loadMany(1500), 'Loaded 1,500 sample posts', true)}>
                Load 1,500 posts
              </Button>
              <Button variant="danger" onClick={sampleTool(() => SampleSource.reset(), 'Sample data reset', true)}>
                Reset sample data
              </Button>
            </div>
          </div>
        )}
      </Section>

      <Section title="Keywords and score" id="kw-h">
        <p className="m-0 text-sm text-ink-2">The extension reads these from the Sheet at the start of each session.</p>
        <ChipEditor label="Your skills" values={draft.skills} onChange={setList('skills')} />
        <ChipEditor label="Hiring words (French)" values={draft.hiring_fr} onChange={setList('hiring_fr')} />
        <ChipEditor label="Hiring words (English)" values={draft.hiring_en} onChange={setList('hiring_en')} />
        <ChipEditor label="Cities" values={draft.cities} onChange={setList('cities')} />
        <ChipEditor label="Searches the extension runs" values={draft.search_queries} onChange={setList('search_queries')} placeholder="e.g. recrute Power BI" />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="threshold" className="text-sm font-semibold">
            Minimum score to send to the Sheet: <span className="font-mono">{draft.threshold}</span>
          </label>
          <input id="threshold" type="range" min={0} max={100} step={5} value={draft.threshold} onChange={(e) => setDraft((d) => ({ ...d, threshold: Number(e.target.value) }))} className="accent-[var(--primary)]" />
        </div>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="pb-1 text-sm font-semibold">Points for each part of the score</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(Object.keys(WEIGHT_LABEL) as (keyof ScoreDetail)[]).map((k) => (
              <label key={k} className="flex flex-col gap-1 text-xs text-muted">
                {WEIGHT_LABEL[k]}
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draft.weights[k]}
                  onChange={(e) => setDraft((d) => ({ ...d, weights: { ...d.weights, [k]: Math.max(0, Math.min(100, Number(e.target.value) || 0)) } }))}
                  className="min-h-11 rounded-[10px] border border-line-2 bg-bg px-2 font-mono text-ink"
                />
              </label>
            ))}
          </div>
          <span className="text-xs text-muted">
            Total {Object.values(draft.weights).reduce((a, b) => a + b, 0)} points{Object.values(draft.weights).reduce((a, b) => a + b, 0) !== 100 ? '. Scores are scaled to 100.' : '.'}
          </span>
        </fieldset>
        <div className="flex gap-2">
          <Button variant="primary" onClick={() => void saveKeywords()} disabled={!dirty || saving}>
            {saving ? <Spinner label="Saving" /> : null} Save keywords
          </Button>
          <Button variant="ghost" onClick={() => setDraft(config)} disabled={!dirty}>
            Undo changes
          </Button>
        </div>
      </Section>

      <Section title="Look" id="look-h">
        <div className="flex flex-col gap-1">
          <label htmlFor="your-name" className="text-sm font-semibold">
            Your first name <span className="font-normal text-muted">(greeting and email sign-off, kept on this device)</span>
          </label>
          <input
            id="your-name"
            type="text"
            autoComplete="given-name"
            maxLength={40}
            value={settings.name}
            onChange={(e) => updateSettings({ name: e.target.value })}
            className="min-h-11 rounded-[10px] border border-line-2 bg-bg px-3 text-ink"
          />
        </div>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Look">
          {(
            [
              ['dark', 'Signal', 'Dark, mint accent'],
              ['light', 'Morning Paper', 'Light, paper and serif'],
            ] as const
          ).map(([t, name, sub]) => (
            <label key={t} className={`flex min-h-14 cursor-pointer items-center gap-2 rounded-[10px] border px-3 ${settings.theme === t ? 'border-primary bg-selected' : 'border-line-2'}`}>
              <input type="radio" name="theme" value={t} checked={settings.theme === t} onChange={() => updateSettings({ theme: t })} className="accent-[var(--primary)]" />
              <span className="flex flex-col">
                <span className="font-semibold">{name}</span>
                <span className="text-xs text-muted">{sub}</span>
              </span>
            </label>
          ))}
        </div>
      </Section>

      <Section title="Phone app" id="app-h">
        {install.installed ? (
          <p className="m-0 text-sm text-ink-2">Radar is installed on this device. Share a LinkedIn post to Radar to add it to your Inbox.</p>
        ) : install.evt ? (
          <Button
            variant="primary"
            onClick={async () => {
              await install.evt!.prompt()
              install.clear()
            }}
          >
            Install Radar on this device
          </Button>
        ) : (
          <ol className="m-0 flex flex-col gap-1 pl-5 text-sm text-ink-2">
            <li>Open Radar in Chrome on your Android phone.</li>
            <li>Tap the menu (three dots), then Add to Home screen, then Install.</li>
            <li>In the LinkedIn app, tap Share on a post, then pick Radar.</li>
          </ol>
        )}
      </Section>
    </div>
  )
}
