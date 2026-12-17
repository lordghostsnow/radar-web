// Talks to the Apps Script web app that sits on the Radar Google Sheet.
// Every call is a POST with a text/plain body, so the browser makes no CORS
// preflight (Apps Script cannot answer one) and the token never sits in a URL.

import { rowToPost, rowsToPosts, toDate, toInt, toList } from '../lib/mapping'
import type { AlertKind, ExtensionStatus, Post, RadarConfig, SharedInput } from '../types'
import { normalizeConfig, RadarError, type DataSource, type PostPatch } from './source'

type Fetch = typeof fetch

const TIMEOUT_MS = 20000

export class SheetSource implements DataSource {
  readonly kind = 'sheet' as const
  private readonly url: string
  private readonly token: string
  private readonly fetchImpl: Fetch
  private readonly timeoutMs: number

  constructor(url: string, token: string, fetchImpl?: Fetch, timeoutMs = TIMEOUT_MS) {
    if (!url || !token) throw new RadarError('not_configured', 'Add your Apps Script URL and token in Settings.')
    this.url = url.trim()
    this.token = token.trim()
    this.fetchImpl = fetchImpl ?? ((...a) => fetch(...a))
    this.timeoutMs = timeoutMs
  }

  // Every call is a POST so the token stays out of URLs and server logs.
  private async call(action: string, body?: Record<string, unknown>): Promise<unknown> {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs)
    let res: Response
    try {
      res = await this.fetchImpl(this.url, {
        method: 'POST',
        signal: ctrl.signal,
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token: this.token, ...body }),
      })
    } catch (e) {
      if (ctrl.signal.aborted) throw new RadarError('timeout', 'The Sheet took too long to answer.')
      throw new RadarError('network', `Could not reach the Sheet (${(e as Error).message || 'network error'}).`)
    } finally {
      clearTimeout(timer)
    }

    const text = await res.text()
    let json: { ok?: boolean; data?: unknown; error?: string }
    try {
      json = JSON.parse(text)
    } catch {
      // A Google sign-in page or an HTML error means the deployment is not
      // set to "Anyone" or the URL is not the /exec one.
      throw new RadarError('bad_response', 'The Apps Script URL did not answer with data. Check that it ends in /exec and is deployed for "Anyone".')
    }
    if (!res.ok && json.ok !== false) throw new RadarError('server', `Apps Script answered ${res.status}.`)
    if (json.ok === false) {
      if (json.error === 'unauthorized') throw new RadarError('unauthorized', 'The token was refused. Check it matches RADAR_TOKEN in the script properties.')
      throw new RadarError('server', json.error || 'Apps Script reported an error.')
    }
    return json.data
  }

  async listPosts(): Promise<Post[]> {
    return rowsToPosts(await this.call('listPosts', { status: 'open' }))
  }

  async updatePost(post_id: string, patch: PostPatch): Promise<void> {
    await this.call('updateStatus', { post_id, ...patch })
  }

  async addShared(input: SharedInput): Promise<{ post: Post; created: boolean }> {
    const data = (await this.call('addShared', { ...input })) as { post?: Record<string, unknown>; created?: boolean }
    const post = data?.post ? rowToPost(data.post) : null
    if (!post) throw new RadarError('bad_response', 'The Sheet did not return the new row.')
    return { post, created: !!data.created }
  }

  async getConfig(): Promise<RadarConfig> {
    return normalizeConfig(await this.call('getConfig'))
  }

  async setConfig(config: RadarConfig): Promise<void> {
    await this.call('setConfig', { config })
  }

  async getStatus(): Promise<ExtensionStatus> {
    return parseStatus(await this.call('getStatus'))
  }
}

const ALERT_KINDS: AlertKind[] = ['captcha', 'checkpoint', 'unusual_activity', 'logged_out', 'selectors']

export function parseStatus(raw: unknown): ExtensionStatus {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const a = r.alert && typeof r.alert === 'object' ? (r.alert as Record<string, unknown>) : null
  const kind = String(a?.alert_kind ?? a?.kind ?? '') as AlertKind
  const state = ['running', 'idle', 'paused'].includes(String(r.state)) ? (r.state as ExtensionStatus['state']) : 'unknown'
  return {
    state,
    alert: a
      ? {
          at: toDate(a.at) ?? new Date().toISOString(),
          kind: ALERT_KINDS.includes(kind) ? kind : 'checkpoint',
          page_path: String(a.page_path ?? ''),
          detail: String(a.detail ?? ''),
          notified: toList(a.notified),
          posts_read: toInt(a.posts_read),
          posts_sent: toInt(a.posts_sent),
        }
      : null,
    last_session_at: toDate(r.last_session_at),
    last_posts_read: r.last_posts_read == null || r.last_posts_read === '' ? null : toInt(r.last_posts_read),
    last_posts_sent: r.last_posts_sent == null || r.last_posts_sent === '' ? null : toInt(r.last_posts_sent),
    checked_at: new Date().toISOString(),
  }
}
