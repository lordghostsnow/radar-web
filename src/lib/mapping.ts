// Converts rows as Apps Script returns them (header → cell value) into typed
// Posts. Sheets hands back booleans as true/"TRUE"/"VRAI", numbers as strings,
// dates as ISO strings or empty cells, and JSON as text: all handled here.

import { STATUSES, type Post, type ScoreDetail, type Source, type Status } from '../types'
import { canonicalPostUrl } from './linkedin'

type Row = Record<string, unknown>

const str = (v: unknown): string => (v == null ? '' : String(v)).trim()

export function toBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v
  const s = str(v).toLowerCase()
  return s === 'true' || s === 'vrai' || s === '1' || s === 'yes' || s === 'oui'
}

export function toInt(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : parseFloat(str(v).replace(',', '.'))
  return Number.isFinite(n) ? Math.round(n) : fallback
}

export function toDate(v: unknown): string | null {
  const s = str(v)
  if (!s) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

export function toList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(str).filter(Boolean)
  return str(v)
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
}

export function toScoreDetail(v: unknown): ScoreDetail {
  if (v && typeof v === 'object') return v as ScoreDetail
  const s = str(v)
  if (!s) return {}
  try {
    const parsed = JSON.parse(s)
    return parsed && typeof parsed === 'object' ? (parsed as ScoreDetail) : {}
  } catch {
    return {}
  }
}

export function toStatus(v: unknown): Status {
  const s = str(v).toLowerCase() as Status
  return (STATUSES as readonly string[]).includes(s) ? s : 'inbox'
}

function toSource(v: unknown): Source {
  const s = str(v).toLowerCase()
  return s === 'search' || s === 'share' ? s : 'feed'
}

/** Returns null for rows without a post_id (blank or broken lines in the Sheet). */
export function rowToPost(row: Row): Post | null {
  const post_id = str(row.post_id)
  if (!post_id) return null
  const score = Math.max(0, Math.min(100, toInt(row.score)))
  return {
    post_id,
    url: str(row.url) || canonicalPostUrl(post_id),
    source: toSource(row.source),
    search_query: str(row.search_query),
    author_name: str(row.author_name),
    author_headline: str(row.author_headline),
    author_url: str(row.author_url),
    posted_rel: str(row.posted_rel),
    posted_at: toDate(row.posted_at),
    captured_at: toDate(row.captured_at) ?? new Date(0).toISOString(),
    lang: str(row.lang).toLowerCase(),
    text: str(row.text),
    is_hiring: toBool(row.is_hiring),
    tags: toList(row.tags),
    city: str(row.city),
    contact_email: str(row.contact_email),
    score,
    score_detail: toScoreDetail(row.score_detail),
    screenshot_url: str(row.screenshot_url),
    status: toStatus(row.status),
    status_at: toDate(row.status_at),
    notes: str(row.notes),
    cv_gaps: str(row.cv_gaps),
    seen_count: toInt(row.seen_count, 1),
    last_seen_at: toDate(row.last_seen_at),
  }
}

/** Maps rows and drops duplicates by post_id, keeping the first one. */
export function rowsToPosts(rows: unknown): Post[] {
  if (!Array.isArray(rows)) return []
  const seen = new Set<string>()
  const out: Post[] = []
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue
    const p = rowToPost(r as Row)
    if (!p || seen.has(p.post_id)) continue
    seen.add(p.post_id)
    out.push(p)
  }
  return out
}

/** A short title for a post: the first meaningful line of its text. */
export function postTitle(p: Pick<Post, 'text' | 'source' | 'url'>): string {
  const line = p.text
    .split(/\n+/)
    .map((l) => l.trim())
    .find((l) => l.length > 3)
  if (line) return line.length > 110 ? line.slice(0, 107).trimEnd() + '…' : line
  return p.source === 'share' ? 'Post shared from your phone' : 'LinkedIn post'
}
