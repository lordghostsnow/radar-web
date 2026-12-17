// Sample-data mode: everything stays in this browser. It follows the same
// rules as the Apps Script API (dedupe on post_id, status writes, config) so
// the screens behave the same once the real Sheet is connected.

import { load, remove, save } from '../lib/storage'
import type { ExtensionStatus, Post, RadarConfig, SharedInput } from '../types'
import { manyPosts, samplePosts } from './sampleData'
import { DEFAULT_CONFIG, normalizeConfig, type DataSource, type PostPatch } from './source'

const KEY_POSTS = 'sample.posts.v1'
const KEY_CONFIG = 'sample.config.v1'
const KEY_EXT = 'sample.ext.v1'

export interface SampleExtState {
  paused: boolean
  kind: 'captcha' | 'checkpoint' | 'unusual_activity' | 'logged_out' | 'selectors'
  at: string
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class SampleSource implements DataSource {
  readonly kind = 'sample' as const
  private posts: Post[]
  private config: RadarConfig
  private readonly delay: number

  constructor(opts: { delay?: number; posts?: Post[] } = {}) {
    this.delay = opts.delay ?? 120
    this.posts = opts.posts ?? load<Post[] | null>(KEY_POSTS, null) ?? samplePosts()
    this.config = normalizeConfig(load(KEY_CONFIG, DEFAULT_CONFIG))
  }

  private persist() {
    save(KEY_POSTS, this.posts)
  }

  async listPosts(): Promise<Post[]> {
    await wait(this.delay)
    return this.posts.map((p) => ({ ...p, tags: [...p.tags] }))
  }

  async updatePost(post_id: string, patch: PostPatch): Promise<void> {
    await wait(this.delay / 2)
    const p = this.posts.find((x) => x.post_id === post_id)
    if (!p) throw new Error('Post not found in sample data.')
    if (patch.status && patch.status !== p.status) {
      p.status = patch.status
      p.status_at = new Date().toISOString()
    }
    if (patch.notes !== undefined) p.notes = patch.notes
    this.persist()
  }

  async addShared(input: SharedInput): Promise<{ post: Post; created: boolean }> {
    await wait(this.delay)
    const existing = this.posts.find((p) => p.post_id === input.post_id)
    if (existing) {
      // Same rule as the Sheet: never touch status, only fill empty fields.
      if (!existing.notes && input.note) existing.notes = input.note
      existing.seen_count += 1
      existing.last_seen_at = new Date().toISOString()
      this.persist()
      return { post: { ...existing }, created: false }
    }
    const now = new Date().toISOString()
    const post: Post = {
      post_id: input.post_id,
      url: input.url,
      source: 'share',
      search_query: '',
      author_name: '',
      author_headline: '',
      author_url: '',
      posted_rel: '',
      posted_at: null,
      captured_at: now,
      lang: '',
      text: '',
      is_hiring: false,
      tags: [],
      city: '',
      contact_email: '',
      score: 0,
      score_detail: {},
      screenshot_url: '',
      status: 'inbox',
      status_at: now,
      notes: input.note,
      cv_gaps: '',
      seen_count: 1,
      last_seen_at: now,
    }
    this.posts.unshift(post)
    this.persist()
    return { post: { ...post }, created: true }
  }

  async getConfig(): Promise<RadarConfig> {
    await wait(this.delay / 2)
    return structuredClone(this.config)
  }

  async setConfig(config: RadarConfig): Promise<void> {
    await wait(this.delay / 2)
    this.config = normalizeConfig(config)
    save(KEY_CONFIG, this.config)
  }

  async getStatus(): Promise<ExtensionStatus> {
    const ext = load<SampleExtState | null>(KEY_EXT, null)
    const lastSession = new Date(Date.now() - 95 * 60000).toISOString()
    if (ext?.paused) {
      return {
        state: 'paused',
        alert: {
          at: ext.at,
          kind: ext.kind,
          page_path: ext.kind === 'selectors' ? '/feed/' : '/checkpoint/challenge',
          detail: ext.kind === 'selectors' ? 'No posts found after 5 scrolls' : 'Captcha detected, session stopped',
          notified: ['chrome', 'telegram', 'email'],
          posts_read: 96,
          posts_sent: 4,
        },
        last_session_at: ext.at,
        last_posts_read: 96,
        last_posts_sent: 4,
        checked_at: new Date().toISOString(),
      }
    }
    return { state: 'idle', alert: null, last_session_at: lastSession, last_posts_read: 118, last_posts_sent: 6, checked_at: new Date().toISOString() }
  }

  // Demo helpers used from the Setup screen in sample mode.
  static simulateAlert(kind: SampleExtState['kind'] = 'captcha') {
    save(KEY_EXT, { paused: true, kind, at: new Date().toISOString() } satisfies SampleExtState)
  }
  static clearAlert() {
    remove(KEY_EXT)
  }
  static reset() {
    remove(KEY_POSTS)
    remove(KEY_CONFIG)
    remove(KEY_EXT)
  }
  static loadMany(n: number) {
    save(KEY_POSTS, manyPosts(n))
  }
}
