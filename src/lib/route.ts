import { useEffect, useState } from 'react'

export const ROUTES = ['today', 'inbox', 'pipeline', 'config', 'share'] as const
export type Route = (typeof ROUTES)[number]

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#\/?/, '').split(/[?/]/)[0]
  return (ROUTES as readonly string[]).includes(h) ? (h as Route) : 'today'
}

export function go(route: Route) {
  if (location.hash !== `#${route}`) location.hash = route
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash))
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

/** True when the screen is at least `px` wide. Re-renders on change. */
export function useMinWidth(px: number): boolean {
  const q = `(min-width: ${px}px)`
  const get = () => (typeof window.matchMedia === 'function' ? window.matchMedia(q).matches : window.innerWidth >= px)
  const [ok, setOk] = useState(get)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      const on = () => setOk(window.innerWidth >= px)
      window.addEventListener('resize', on)
      return () => window.removeEventListener('resize', on)
    }
    const m = window.matchMedia(q)
    const on = () => setOk(m.matches)
    on()
    m.addEventListener?.('change', on)
    return () => m.removeEventListener?.('change', on)
  }, [q, px])
  return ok
}
