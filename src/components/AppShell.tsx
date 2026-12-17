import type { ReactNode } from 'react'
import { useStore } from '../data/store'
import type { Route } from '../lib/route'
import { AlertBanner, ExtChip } from './ExtStatus'
import { Toasts } from './Toasts'
import { Icon } from './ui'

const NAV: { route: Route; label: string; icon: ReactNode }[] = [
  { route: 'today', label: 'Today', icon: Icon.today },
  { route: 'inbox', label: 'Inbox', icon: Icon.inbox },
  { route: 'pipeline', label: 'Pipeline', icon: Icon.pipeline },
  { route: 'config', label: 'Settings', icon: Icon.config },
]

export function ThemeToggle() {
  const { settings, updateSettings } = useStore()
  const dark = settings.theme === 'dark'
  return (
    <button
      type="button"
      onClick={() => updateSettings({ theme: dark ? 'light' : 'dark' })}
      className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-line-2 text-ink-2"
      aria-label={dark ? 'Switch to the light look (Morning Paper)' : 'Switch to the dark look (Signal)'}
      title={dark ? 'Morning Paper (light)' : 'Signal (dark)'}
      data-testid="theme-toggle"
    >
      {dark ? Icon.sun : Icon.moon}
    </button>
  )
}

function Wordmark() {
  return (
    <span className="flex items-center gap-2 font-head text-lg font-bold">
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="none" stroke="var(--primary)" strokeWidth="2" />
        <circle cx="12" cy="12" r="5" fill="none" stroke="var(--primary)" strokeWidth="2" opacity=".5" />
        <path d="M12 12 L19 6" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      Radar
    </span>
  )
}

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { posts, settings } = useStore()
  const inboxCount = posts.filter((p) => p.status === 'inbox').length
  const active = route === 'share' ? 'inbox' : route

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-panel focus:p-2">
        Skip to content
      </a>

      {/* Desktop side nav */}
      <aside className="hidden w-60 flex-none flex-col gap-1 border-r border-line bg-panel px-3.5 py-5 lg:flex" aria-label="Main">
        <div className="flex items-center justify-between px-2.5 pb-5">
          <Wordmark />
          <ThemeToggle />
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map((n) => (
            <a
              key={n.route}
              href={`#${n.route}`}
              aria-current={active === n.route ? 'page' : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 no-underline ${active === n.route ? 'bg-selected font-semibold text-ink' : 'text-ink-2 hover:bg-panel-2'}`}
            >
              {n.icon}
              <span className="flex-1">{n.label}</span>
              {n.route === 'inbox' && inboxCount > 0 && <span className="font-mono text-xs text-muted">{inboxCount}</span>}
            </a>
          ))}
        </nav>
        <div className="flex-1" />
        <ExtChip />
        {settings.mode === 'sample' && <div className="px-2 pt-2 text-xs text-muted">Sample data. Connect your Sheet in Settings.</div>}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Phone header */}
        <header className="pt-safe sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-bg/95 px-4 py-2 backdrop-blur lg:hidden">
          <Wordmark />
          <div className="flex items-center gap-3">
            <a href="#config" className="no-underline" aria-label="Extension status, open Settings">
              <ExtChip compact />
            </a>
            <ThemeToggle />
          </div>
        </header>

        <AlertBanner />
        {settings.mode === 'sample' && (
          <div className="border-b border-line bg-panel-2 px-4 py-1.5 text-center text-xs text-ink-2 lg:hidden" data-testid="sample-note">
            You are looking at sample data.
          </div>
        )}

        <main id="main" className="flex min-h-0 flex-1 flex-col pb-20 lg:pb-0" tabIndex={-1}>
          {children}
        </main>

        {/* Phone bottom tabs */}
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-panel lg:hidden" aria-label="Main">
          {NAV.map((n) => (
            <a
              key={n.route}
              href={`#${n.route}`}
              aria-current={active === n.route ? 'page' : undefined}
              className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] no-underline ${active === n.route ? 'text-primary' : 'text-muted'}`}
            >
              {n.icon}
              {n.label}
              {n.route === 'inbox' && inboxCount > 0 && (
                <span className="absolute top-1.5 left-[calc(50%+6px)] rounded-full bg-primary px-1.5 font-mono text-[10px] leading-4 text-on-primary">{inboxCount > 99 ? '99+' : inboxCount}</span>
              )}
            </a>
          ))}
        </nav>
      </div>
      <Toasts />
    </div>
  )
}
