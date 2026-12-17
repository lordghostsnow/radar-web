// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { loadGas, type Gas } from './gas'

let gas: Gas
let token: string
const call = (action: string, body: Record<string, unknown> = {}) => gas.post({ action, token, ...body })

const extPost = (id: string, extra: Record<string, unknown> = {}) => ({
  post_id: id,
  url: `https://www.linkedin.com/feed/update/${id}/`,
  author_name: 'Talent team',
  text: 'Nous recrutons un consultant Power BI',
  tags: ['Power BI', 'DAX'],
  score: 82,
  score_detail: { hiring: 25, skills: 30 },
  lang: 'fr',
  is_hiring: true,
  ...extra,
})

beforeEach(() => {
  gas = loadGas()
  token = gas.ctx.setup()
})

describe('setup', () => {
  it('creates the three tabs with headers and a long random token', () => {
    expect([...gas.sheets.keys()]).toEqual(['posts', 'config', 'logs'])
    expect(gas.sheets.get('posts')!.grid[0]).toContain('post_id')
    expect(gas.sheets.get('posts')!.grid[0]).toHaveLength(25)
    expect(gas.sheets.get('logs')!.grid[0]).toContain('resolved_at')
    expect(gas.sheets.get('posts')!.frozen).toBe(1)
    expect(token).toMatch(/^[0-9a-z]{64}$/)
    expect(gas.ctx.setup()).toBe(token) // running it again keeps the token
  })
  it('adds missing columns to an older sheet without losing data', () => {
    const s = gas.sheets.get('posts')!
    s.grid = [['post_id', 'status'], ['a', 'kept']]
    gas.ctx.setup()
    expect(s.grid[0].slice(0, 2)).toEqual(['post_id', 'status'])
    expect(s.grid[0]).toContain('notes')
    expect(call('listPosts').data[0]).toMatchObject({ post_id: 'a', status: 'kept' })
  })
})

describe('token', () => {
  it('refuses a missing, wrong or partial token', () => {
    expect(gas.post({ action: 'listPosts' })).toEqual({ ok: false, error: 'unauthorized' })
    expect(gas.post({ action: 'listPosts', token: 'x' })).toEqual({ ok: false, error: 'unauthorized' })
    expect(gas.post({ action: 'listPosts', token: token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a') })).toEqual({ ok: false, error: 'unauthorized' })
    expect(gas.post({ action: 'upsertPosts', token: 'x', posts: [extPost('a')] }).ok).toBe(false)
    expect(gas.sheets.get('posts')!.getLastRow()).toBe(1)
  })
  it('refuses everything before setup has made a token', () => {
    const fresh = loadGas()
    expect(fresh.post({ action: 'listPosts', token: '' })).toEqual({ ok: false, error: 'unauthorized' })
  })
  it('a bare GET only says the API is alive and needs a token for data', () => {
    expect(JSON.parse(gas.ctx.doGet({ parameter: {} }).content)).toEqual({ ok: true, data: { name: 'Radar API', version: 1 } })
    expect(JSON.parse(gas.ctx.doGet({ parameter: { action: 'listPosts' } }).content).error).toBe('unauthorized')
    expect(JSON.parse(gas.ctx.doGet({ parameter: { action: 'listPosts', token } }).content).ok).toBe(true)
  })
  it('answers bad JSON and unknown actions cleanly', () => {
    expect(JSON.parse(gas.ctx.doPost({ postData: { contents: '{nope' } }).content)).toEqual({ ok: false, error: 'bad_json' })
    expect(call('dropTable')).toEqual({ ok: false, error: 'unknown_action' })
  })
  it('rotateToken makes a new token and the old one stops working', () => {
    const old = token
    token = (gas.ctx as unknown as { rotateToken: () => string }).rotateToken()
    expect(token).not.toBe(old)
    expect(gas.post({ action: 'listPosts', token: old }).error).toBe('unauthorized')
    expect(call('listPosts').ok).toBe(true)
  })
})

describe('upsertPosts (extension writes)', () => {
  it('inserts new posts as inbox with timestamps', () => {
    const r = call('upsertPosts', { posts: [extPost('urn:li:activity:1'), extPost('urn:li:activity:2')] })
    expect(r.data).toEqual({ inserted: 2, updated: 0, skipped: 0 })
    const [a] = gas.sheets.get('posts')!.objects()
    expect(a).toMatchObject({ post_id: 'urn:li:activity:1', status: 'inbox', seen_count: 1, tags: 'Power BI, DAX', score: 82, is_hiring: true, source: 'feed' })
    expect(JSON.parse(String(a.score_detail))).toEqual({ hiring: 25, skills: 30 })
    expect(String(a.status_at)).toMatch(/^\d{4}-/)
    expect(String(a.captured_at)).toMatch(/^\d{4}-/)
  })
  it('dedupes on post_id: never touches status or notes, only fills blanks and counts sightings', () => {
    call('upsertPosts', { posts: [extPost('urn:li:activity:1', { contact_email: '' })] })
    call('updateStatus', { post_id: 'urn:li:activity:1', status: 'applied', notes: 'sent CV' })
    const r = call('upsertPosts', { posts: [extPost('urn:li:activity:1', { text: 'CHANGED', contact_email: 'rh@exemple.ma', status: 'inbox', notes: 'overwrite?', score: 10 })] })
    expect(r.data).toEqual({ inserted: 0, updated: 1, skipped: 0 })
    const rows = gas.sheets.get('posts')!.objects()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ status: 'applied', notes: 'sent CV', text: 'Nous recrutons un consultant Power BI', contact_email: 'rh@exemple.ma', score: 82, seen_count: 2 })
  })
  it('dedupes inside one batch too', () => {
    const r = call('upsertPosts', { posts: [extPost('urn:li:activity:5'), extPost('urn:li:activity:5'), { post_id: '' }, null] })
    expect(r.data).toEqual({ inserted: 1, updated: 1, skipped: 2 })
    expect(gas.sheets.get('posts')!.objects()).toHaveLength(1)
    expect(gas.sheets.get('posts')!.objects()[0].seen_count).toBe(2)
  })
  it('clamps score, cleans source and refuses oversized batches', () => {
    call('upsertPosts', { posts: [extPost('a', { score: 300, source: 'hack' })] })
    expect(gas.sheets.get('posts')!.objects()[0]).toMatchObject({ score: 100, source: 'feed' })
    expect(call('upsertPosts', { posts: Array.from({ length: 201 }, (_, i) => extPost(`p${i}`)) })).toMatchObject({ ok: false })
    expect(call('upsertPosts', { posts: 'x' })).toMatchObject({ ok: false, error: 'posts must be a list' })
  })
  it('stops post text being read as a formula', () => {
    call('upsertPosts', { posts: [extPost('f1', { text: '=IMPORTXML("http://x")', author_name: '+212 600' })] })
    const row = gas.sheets.get('posts')!.objects()[0]
    expect(row.text).toBe('\'=IMPORTXML("http://x")')
    expect(row.author_name).toBe("'+212 600")
  })
  it('uses a lock for every write', () => {
    call('upsertPosts', { posts: [extPost('a')] })
    expect(gas.locks.max).toBe(1)
    expect(gas.locks.held).toBe(0)
  })
  it('handles 1,500 rows', () => {
    for (let b = 0; b < 8; b++) call('upsertPosts', { posts: Array.from({ length: 200 }, (_, i) => extPost(`urn:li:activity:${b * 200 + i}`)) })
    const list = call('listPosts', { status: 'all' })
    expect(list.data).toHaveLength(1600)
  })
})

describe('reads and status writes', () => {
  beforeEach(() => {
    call('upsertPosts', { posts: [extPost('a'), extPost('b'), extPost('c')] })
    call('updateStatus', { post_id: 'b', status: 'archived' })
    call('updateStatus', { post_id: 'c', status: 'interview' })
  })
  it('listPosts open leaves out archived, and filters by status', () => {
    expect(call('listPosts', { status: 'open' }).data.map((p: { post_id: string }) => p.post_id)).toEqual(['a', 'c'])
    expect(call('listPosts').data).toHaveLength(2)
    expect(call('listPosts', { status: 'all' }).data).toHaveLength(3)
    expect(call('listPosts', { status: 'interview' }).data.map((p: { post_id: string }) => p.post_id)).toEqual(['c'])
  })
  it('listPosts skips duplicate rows someone pasted by hand', () => {
    const s = gas.sheets.get('posts')!
    s.grid.push([...s.grid[1]])
    expect(call('listPosts', { status: 'all' }).data).toHaveLength(3)
  })
  it('updateStatus changes status_at only when the status changes, and validates input', () => {
    const before = gas.sheets.get('posts')!.objects()[2].status_at
    const r = call('updateStatus', { post_id: 'c', status: 'interview', notes: 'Tuesday 10:00' })
    expect(r.data).toMatchObject({ status: 'interview', notes: 'Tuesday 10:00', status_at: before })
    expect(call('updateStatus', { post_id: 'c', status: 'hired' })).toEqual({ ok: false, error: 'bad_status' })
    expect(call('updateStatus', { post_id: 'zzz', status: 'kept' })).toEqual({ ok: false, error: 'not_found' })
    expect(call('updateStatus', { status: 'kept' })).toMatchObject({ ok: false })
  })
})

describe('addShared (phone)', () => {
  it('adds a new shared link as an inbox row', () => {
    const r = call('addShared', { post_id: 'urn:li:activity:9', url: 'https://www.linkedin.com/feed/update/urn:li:activity:9/', note: 'from phone' })
    expect(r.data.created).toBe(true)
    expect(r.data.post).toMatchObject({ source: 'share', status: 'inbox', notes: 'from phone', score: 0, seen_count: 1 })
  })
  it('a known post keeps its status; the note fills only an empty one', () => {
    call('upsertPosts', { posts: [extPost('urn:li:activity:9')] })
    call('updateStatus', { post_id: 'urn:li:activity:9', status: 'kept' })
    const r = call('addShared', { post_id: 'urn:li:activity:9', url: 'https://www.linkedin.com/feed/update/urn:li:activity:9/', note: 'n1' })
    expect(r.data.created).toBe(false)
    expect(r.data.post).toMatchObject({ status: 'kept', notes: 'n1', seen_count: 2 })
    expect(call('addShared', { post_id: 'urn:li:activity:9', url: 'https://www.linkedin.com/x', note: 'n2' }).data.post.notes).toBe('n1')
    expect(gas.sheets.get('posts')!.objects()).toHaveLength(1)
  })
  it('only accepts LinkedIn links', () => {
    expect(call('addShared', { post_id: 'x', url: 'https://evil.com/a' })).toEqual({ ok: false, error: 'not_linkedin' })
    expect(call('addShared', { post_id: 'x', url: 'https://linkedin.com.evil.com/a' })).toEqual({ ok: false, error: 'not_linkedin' })
    expect(call('addShared', { post_id: 'x', url: 'https://lnkd.in/abc' }).ok).toBe(true)
  })
})

describe('config', () => {
  it('saves known keys as JSON and reads them back', () => {
    call('setConfig', { config: { skills: ['Power BI', 'DAX'], threshold: 60, weights: { hiring: 25 }, evil: 'x' } })
    expect(call('getConfig').data).toEqual({ skills: ['Power BI', 'DAX'], threshold: 60, weights: { hiring: 25 } })
    call('setConfig', { config: { threshold: 70 } })
    expect(call('getConfig').data.threshold).toBe(70)
    expect(gas.sheets.get('config')!.objects()).toHaveLength(3)
    expect(call('setConfig', {})).toMatchObject({ ok: false })
  })
})

describe('extension status and alerts', () => {
  it('idle when nothing happened yet', () => {
    expect(call('getStatus').data).toEqual({ state: 'idle', alert: null, last_session_at: null, last_posts_read: null, last_posts_sent: null })
  })
  it('running during a session, idle after it with its counts', () => {
    call('log', { entry: { type: 'session_start' } })
    expect(call('getStatus').data.state).toBe('running')
    call('log', { entry: { type: 'session_end', posts_read: 118, posts_sent: 6 } })
    expect(call('getStatus').data).toMatchObject({ state: 'idle', last_posts_read: 118, last_posts_sent: 6 })
  })
  it('a captcha alert pauses, sends Telegram and email, and Resume clears it', () => {
    gas.props.set('TELEGRAM_BOT_TOKEN', 'bot')
    gas.props.set('TELEGRAM_CHAT_ID', '42')
    call('log', { entry: { type: 'session_start' } })
    const a = call('alert', { entry: { type: 'alert', alert_kind: 'captcha', page_path: '/checkpoint/challenge', notified: ['chrome'], posts_read: 96, posts_sent: 4 } })
    expect(a.data.notified).toBe('chrome, telegram, email')
    expect(gas.fetches[0].url).toBe('https://api.telegram.org/botbot/sendMessage')
    expect(JSON.parse(gas.fetches[0].opts.payload)).toMatchObject({ chat_id: '42', text: expect.stringMatching(/Radar paused: captcha/) })
    expect(gas.mail[0]).toMatchObject({ to: 'owner@example.com', subject: 'Radar paused' })
    const s = call('getStatus').data
    expect(s.state).toBe('paused')
    expect(s.alert).toMatchObject({ alert_kind: 'captcha', page_path: '/checkpoint/challenge', posts_read: 96 })
    call('log', { entry: { type: 'resume' } })
    expect(call('getStatus').data.state).not.toBe('paused')
    expect(String(gas.sheets.get('logs')!.objects().find((r) => r.type === 'alert')!.resolved_at)).toMatch(/^\d{4}-/)
  })
  it('a test alert never pauses', () => {
    const r = call('alert', { entry: { type: 'alert_test', alert_kind: 'captcha' } })
    expect(r.data.type).toBe('alert_test')
    expect(gas.mail[0].body).toMatch(/^\[Test\]/)
    expect(call('getStatus').data.state).toBe('idle')
  })
  it('without Telegram set up, or if email fails, the alert is still logged', () => {
    const g = loadGas({ mailFails: true })
    const t = g.ctx.setup()
    const r = g.post({ action: 'alert', token: t, entry: { type: 'alert', alert_kind: 'checkpoint', notified: ['chrome'] } })
    expect(r.data.notified).toBe('chrome')
    expect(g.post({ action: 'getStatus', token: t }).data.state).toBe('paused')
  })
  it('refuses unknown log types and cleans unknown alert kinds', () => {
    expect(call('log', { entry: { type: 'hack' } })).toEqual({ ok: false, error: 'bad_type' })
    expect(call('alert', { entry: { alert_kind: 'weird' } }).data.alert_kind).toBe('checkpoint')
  })
})
