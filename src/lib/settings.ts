// Settings that belong to this device only (never written to the Sheet).
// The token lives here and in the Apps Script properties, never in the code.

import { load, save } from './storage'

export type Theme = 'dark' | 'light'
export type Mode = 'sample' | 'sheet'

export interface AppSettings {
  mode: Mode
  scriptUrl: string
  token: string
  theme: Theme
  /** First name for the greeting and email sign-off. Device only. */
  name: string
}

const KEY = 'settings.v1'

export const DEFAULT_SETTINGS: AppSettings = { mode: 'sample', scriptUrl: '', token: '', theme: 'dark', name: '' }

export function loadSettings(): AppSettings {
  const s = load<Partial<AppSettings>>(KEY, {})
  return {
    mode: s.mode === 'sheet' ? 'sheet' : 'sample',
    scriptUrl: typeof s.scriptUrl === 'string' ? s.scriptUrl : '',
    token: typeof s.token === 'string' ? s.token : '',
    theme: s.theme === 'light' ? 'light' : 'dark',
    name: typeof s.name === 'string' ? s.name.slice(0, 40) : '',
  }
}

export function saveSettings(s: AppSettings) {
  save(KEY, s)
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', theme === 'dark' ? '#0D1117' : '#F4F1EA')
}

/** Checks an Apps Script web app URL before saving it. */
export function validateScriptUrl(url: string): string | null {
  const u = url.trim()
  if (!u) return 'Paste the web app URL from Apps Script (Deploy, Manage deployments).'
  let parsed: URL
  try {
    parsed = new URL(u)
  } catch {
    return 'That is not a web address.'
  }
  if (parsed.protocol !== 'https:') return 'The URL must start with https://'
  if (!/^script\.google(usercontent)?\.com$/.test(parsed.hostname)) return 'It should be a script.google.com address.'
  if (!/\/exec\/?$/.test(parsed.pathname)) return 'Use the deployment URL that ends in /exec (not /dev).'
  return null
}
