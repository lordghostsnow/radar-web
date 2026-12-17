import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// jsdom has no matchMedia: emulate a screen width that tests can change.
let width = 390
export function setScreenWidth(px: number) {
  if (typeof window === 'undefined') return
  width = px
  window.innerWidth = px
  window.dispatchEvent(new Event('resize'))
}
const listeners = new Set<() => void>()
if (typeof window !== 'undefined') installDom()
function installDom() {
window.matchMedia = ((query: string) => {
  const min = /min-width:\s*(\d+)px/.exec(query)
  const evaluate = () => (min ? width >= Number(min[1]) : false)
  return {
    get matches() {
      return evaluate()
    },
    media: query,
    onchange: null,
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
    addListener: (cb: () => void) => listeners.add(cb),
    removeListener: (cb: () => void) => listeners.delete(cb),
    dispatchEvent: () => true,
  } as unknown as MediaQueryList
}) as typeof window.matchMedia
window.addEventListener('resize', () => listeners.forEach((cb) => cb()))

Element.prototype.scrollIntoView = function () {}
if (!globalThis.CSS) (globalThis as unknown as { CSS: object }).CSS = {}
if (!CSS.escape) CSS.escape = (s: string) => s.replace(/["\\]/g, '\\$&')
}

beforeEach(() => {
  if (typeof window === 'undefined') return
  localStorage.clear()
  setScreenWidth(390)
  history.replaceState(null, '', '/')
})
afterEach(() => {
  if (typeof window !== 'undefined') cleanup()
  vi.useRealTimers()
})
