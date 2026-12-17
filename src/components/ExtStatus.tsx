import { useStore } from '../data/store'
import { ago, clock } from '../lib/time'
import type { AlertKind, ExtensionStatus } from '../types'
import { Icon } from './ui'

export const ALERT_LABEL: Record<AlertKind, string> = {
  captcha: 'Captcha on LinkedIn',
  checkpoint: 'LinkedIn verification page',
  unusual_activity: 'LinkedIn "unusual activity" warning',
  logged_out: 'Signed out of LinkedIn',
  selectors: 'Posts not found on the page',
}

const CHANNEL: Record<string, string> = { chrome: 'Chrome', telegram: 'Telegram', email: 'email' }

export function statusLine(ext: ExtensionStatus | null): { label: string; detail: string; tone: 'good' | 'warn' | 'danger' | 'muted' } {
  if (!ext) return { label: 'Checking extension…', detail: '', tone: 'muted' }
  if (ext.state === 'paused') {
    const kind = ext.alert ? ALERT_LABEL[ext.alert.kind] : 'LinkedIn check'
    return { label: 'Radar paused', detail: `${kind} · ${ext.alert ? clock(ext.alert.at) : ''}`, tone: 'danger' }
  }
  if (ext.state === 'running') return { label: 'Extension sweeping', detail: 'Session in progress · no warnings', tone: 'good' }
  if (ext.state === 'idle') {
    const counts = ext.last_posts_read != null ? ` · ${ext.last_posts_read} read, ${ext.last_posts_sent ?? 0} sent` : ''
    return { label: 'Extension idle', detail: ext.last_session_at ? `Last session ${ago(ext.last_session_at)}${counts}` : 'No session yet', tone: 'muted' }
  }
  return { label: 'Extension status unknown', detail: 'Could not read the logs tab', tone: 'warn' }
}

const DOT: Record<string, string> = { good: 'var(--good)', warn: 'var(--warn)', danger: 'var(--danger)', muted: 'var(--muted)' }

/** Small card in the side nav (desktop) or header (phone). */
export function ExtChip({ compact = false }: { compact?: boolean }) {
  const { ext } = useStore()
  const s = statusLine(ext)
  if (compact) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted" title={`${s.label}. ${s.detail}`}>
        <span className="h-2 w-2 rounded-full" style={{ background: DOT[s.tone] }} aria-hidden="true" />
        <span className="sr-only">{s.label}</span>
      </span>
    )
  }
  return (
    <div className={`flex flex-col gap-1.5 rounded-xl border p-3.5 ${s.tone === 'danger' ? 'border-danger-line bg-danger-bg' : 'border-line-2 bg-panel'}`} data-testid="ext-chip">
      <div className="flex items-center gap-2.5">
        {ext?.state === 'running' ? (
          <span className="relative h-5 w-5 flex-none overflow-hidden rounded-full border border-good-line" aria-hidden="true">
            <span className="sweep absolute inset-0" style={{ background: 'conic-gradient(from 0deg, var(--good), transparent 30%)' }} />
          </span>
        ) : (
          <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: DOT[s.tone] }} aria-hidden="true" />
        )}
        <span className={`text-sm font-semibold ${s.tone === 'danger' ? 'text-danger' : ''}`}>{s.label}</span>
      </div>
      {s.detail && <div className="text-[13px] text-muted">{s.detail}</div>}
    </div>
  )
}

/** Full-width warning shown on every screen while the extension is paused. */
export function AlertBanner() {
  const { ext, refreshStatus } = useStore()
  if (ext?.state !== 'paused') return null
  const a = ext.alert
  const notified = a?.notified.length ? `Alert sent by ${a.notified.map((n) => CHANNEL[n] ?? n).join(', ')}.` : ''
  return (
    <div role="alert" className="border-b border-danger-line bg-danger-bg px-4 py-3 text-ink lg:px-6" data-testid="alert-banner">
      <div className="mx-auto flex max-w-6xl flex-wrap items-start gap-3">
        <span className="mt-0.5 text-danger">{Icon.alert}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <strong className="text-danger">
            Radar is paused: {a ? ALERT_LABEL[a.kind] : 'LinkedIn check'}
            {a ? ` at ${clock(a.at)}` : ''}
          </strong>
          <span className="text-sm text-ink-2">
            {a?.page_path ? `Page ${a.page_path}. ` : ''}
            {a ? `Session stopped after ${a.posts_read} posts read, ${a.posts_sent} sent. ` : ''}
            Sort it out yourself in Chrome, then press Resume in the extension. {notified}
          </span>
        </div>
        <button type="button" onClick={() => void refreshStatus()} className="min-h-11 rounded-[10px] border border-danger-line px-3 text-sm text-ink-2">
          Check again
        </button>
      </div>
    </div>
  )
}
