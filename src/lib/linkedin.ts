// Turns whatever Android's share sheet hands us into a clean LinkedIn link and
// the same post_id the extension reads from a post's data-urn attribute.
// LinkedIn often puts the link inside `text` ("Check out this post… https://…")
// rather than in `url`, and adds tracking parameters, so both are handled here.

const URL_RE = /https?:\/\/[^\s<>"')]+/gi
const LINKEDIN_HOST_RE = /(^|\.)linkedin\.com$|^lnkd\.in$/i
const URN_RE = /urn:li:(activity|ugcPost|share):(\d{6,25})/i
const SLUG_RE = /-(activity|ugcPost|share)-(\d{6,25})(?:-|$)/i
const JOB_RE = /\/jobs\/view\/(?:[^/]*?-)?(\d{6,15})/i

export interface ParsedShare {
  /** Canonical link with tracking parameters removed. */
  url: string
  /** urn:li:activity:… / urn:li:ugcPost:… / job:… / url:… */
  post_id: string
  kind: 'post' | 'job' | 'short' | 'other'
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/** First LinkedIn link found in the shared url, text or title (in that order). */
export function findLinkedInUrl(...fields: (string | null | undefined)[]): string | null {
  for (const field of fields) {
    if (!field) continue
    const matches = field.match(URL_RE) ?? []
    for (const raw of matches) {
      const cleaned = raw.replace(/[.,;:!?…]+$/, '')
      try {
        const u = new URL(cleaned)
        if (LINKEDIN_HOST_RE.test(u.hostname)) return u.toString()
      } catch {
        /* not a URL, keep looking */
      }
    }
  }
  return null
}

/** Normalises one LinkedIn link. Returns null when it is not a LinkedIn link. */
export function parseLinkedInUrl(input: string): ParsedShare | null {
  let u: URL
  try {
    u = new URL(input.trim())
  } catch {
    return null
  }
  if (!LINKEDIN_HOST_RE.test(u.hostname)) return null

  if (/^lnkd\.in$/i.test(u.hostname)) {
    const url = `https://lnkd.in${u.pathname}`
    return { url, post_id: `url:${url}`, kind: 'short' }
  }

  const path = safeDecode(u.pathname)
  const urn = path.match(URN_RE) ?? path.match(SLUG_RE)
  if (urn) {
    const type = urn[1].toLowerCase() === 'ugcpost' ? 'ugcPost' : urn[1].toLowerCase()
    const post_id = `urn:li:${type}:${urn[2]}`
    return { url: canonicalPostUrl(post_id), post_id, kind: 'post' }
  }

  const job = path.match(JOB_RE) ?? (u.searchParams.get('currentJobId') ? [, u.searchParams.get('currentJobId')!] : null)
  if (job && job[1]) {
    const url = `https://www.linkedin.com/jobs/view/${job[1]}/`
    return { url, post_id: `job:${job[1]}`, kind: 'job' }
  }

  const url = `https://www.linkedin.com${path.replace(/\/+$/, '')}/`
  return { url, post_id: `url:${url}`, kind: 'other' }
}

export function canonicalPostUrl(post_id: string): string {
  if (post_id.startsWith('urn:li:')) return `https://www.linkedin.com/feed/update/${post_id}/`
  if (post_id.startsWith('job:')) return `https://www.linkedin.com/jobs/view/${post_id.slice(4)}/`
  if (post_id.startsWith('url:')) return post_id.slice(4)
  return ''
}

/** Reads Web Share Target parameters (title, text, url) from a query string. */
export function parseShareParams(search: string): { title: string; text: string; url: string } | null {
  const p = new URLSearchParams(search)
  const title = p.get('title') ?? ''
  const text = p.get('text') ?? ''
  const url = p.get('url') ?? ''
  if (!title && !text && !url) return null
  return { title, text, url }
}

/** Whole pipeline: share params → parsed link, or null if no LinkedIn link was shared. */
export function parseShare(params: { title?: string; text?: string; url?: string }): ParsedShare | null {
  const found = findLinkedInUrl(params.url, params.text, params.title)
  return found ? parseLinkedInUrl(found) : null
}
