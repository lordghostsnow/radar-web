import { describe, expect, it, vi } from 'vitest'
import { parseStatus, SheetSource } from './sheet'
import { RadarError } from './source'

const URL_ = 'https://script.google.com/macros/s/AKfy/exec'

function reply(body: unknown, status = 200) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
}

function source(handler: (body: Record<string, unknown>) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit; body: Record<string, unknown> }[] = []
  const f = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body))
    calls.push({ url: String(url), init: init!, body })
    return handler(body)
  }) as unknown as typeof fetch
  return { src: new SheetSource(URL_, 'tok123', f, 200), calls }
}

describe('SheetSource', () => {
  it('needs a URL and a token', () => {
    expect(() => new SheetSource('', 't')).toThrow(RadarError)
    expect(() => new SheetSource(URL_, '')).toThrow(/Settings/)
  })

  it('sends every call as a text/plain POST with the token in the body, never in the URL', async () => {
    const { src, calls } = source(() => reply({ ok: true, data: [] }))
    await src.listPosts()
    expect(calls[0].url).toBe(URL_)
    expect(calls[0].url).not.toContain('tok123')
    expect(calls[0].init.method).toBe('POST')
    expect((calls[0].init.headers as Record<string, string>)['Content-Type']).toMatch(/^text\/plain/)
    expect(calls[0].body).toEqual({ action: 'listPosts', token: 'tok123', status: 'open' })
  })

  it('maps and dedupes listPosts rows', async () => {
    const { src } = source(() => reply({ ok: true, data: [{ post_id: 'a', score: '70' }, { post_id: 'a' }, { post_id: '' }] }))
    const posts = await src.listPosts()
    expect(posts).toHaveLength(1)
    expect(posts[0].score).toBe(70)
  })

  it('writes status and notes', async () => {
    const { src, calls } = source(() => reply({ ok: true, data: {} }))
    await src.updatePost('urn:li:activity:1', { status: 'applied' })
    await src.updatePost('urn:li:activity:1', { notes: 'call Friday' })
    expect(calls[0].body).toMatchObject({ action: 'updateStatus', post_id: 'urn:li:activity:1', status: 'applied' })
    expect(calls[1].body).toMatchObject({ action: 'updateStatus', notes: 'call Friday' })
    expect(calls[1].body).not.toHaveProperty('status')
  })

  it('adds a shared link and reads the returned row', async () => {
    const { src, calls } = source(() => reply({ ok: true, data: { created: true, post: { post_id: 'job:1', source: 'share', status: 'inbox' } } }))
    const r = await src.addShared({ post_id: 'job:1', url: 'https://www.linkedin.com/jobs/view/1/', note: 'n' })
    expect(r.created).toBe(true)
    expect(r.post.source).toBe('share')
    expect(calls[0].body).toMatchObject({ action: 'addShared', post_id: 'job:1', note: 'n' })
  })

  it('reads and saves config', async () => {
    const { src, calls } = source((b) => reply({ ok: true, data: b.action === 'getConfig' ? { threshold: 65, skills: ['DAX'] } : { saved: ['threshold'] } }))
    const c = await src.getConfig()
    expect(c.threshold).toBe(65)
    expect(c.skills).toEqual(['DAX'])
    await src.setConfig(c)
    expect(calls[1].body.config).toEqual(c)
  })

  it('reports a refused token clearly', async () => {
    const { src } = source(() => reply({ ok: false, error: 'unauthorized' }))
    await expect(src.listPosts()).rejects.toMatchObject({ code: 'unauthorized' })
  })

  it('explains an HTML answer (wrong URL or deployment not set to Anyone)', async () => {
    const { src } = source(() => reply('<!doctype html><title>Sign in</title>', 200))
    await expect(src.listPosts()).rejects.toMatchObject({ code: 'bad_response', message: expect.stringMatching(/\/exec/) })
  })

  it('passes through script errors and HTTP errors', async () => {
    await expect(source(() => reply({ ok: false, error: 'not_found' })).src.updatePost('x', { status: 'kept' })).rejects.toMatchObject({ code: 'server', message: 'not_found' })
    await expect(source(() => reply({}, 500)).src.listPosts()).rejects.toMatchObject({ code: 'server' })
  })

  it('times out', async () => {
    const f = ((_u: unknown, init?: RequestInit) =>
      new Promise((_, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))) as unknown as typeof fetch
    await expect(new SheetSource(URL_, 't', f, 30).listPosts()).rejects.toMatchObject({ code: 'timeout' })
  })

  it('reports network failures', async () => {
    const f = (() => Promise.reject(new TypeError('Failed to fetch'))) as unknown as typeof fetch
    await expect(new SheetSource(URL_, 't', f).listPosts()).rejects.toMatchObject({ code: 'network', message: expect.stringMatching(/Failed to fetch/) })
  })
})

describe('parseStatus', () => {
  it('reads a paused status with its alert', () => {
    const s = parseStatus({
      state: 'paused',
      alert: { at: '2026-12-17T09:12:00Z', alert_kind: 'captcha', page_path: '/checkpoint/challenge', notified: 'chrome, telegram, email', posts_read: '96', posts_sent: 4 },
      last_session_at: '2026-12-17T09:12:00Z',
      last_posts_read: 96,
    })
    expect(s.state).toBe('paused')
    expect(s.alert).toMatchObject({ kind: 'captcha', page_path: '/checkpoint/challenge', notified: ['chrome', 'telegram', 'email'], posts_read: 96, posts_sent: 4 })
    expect(s.last_posts_sent).toBeNull()
  })
  it('falls back safely on odd input', () => {
    expect(parseStatus(null).state).toBe('unknown')
    expect(parseStatus({ state: 'flying' }).state).toBe('unknown')
    expect(parseStatus({ state: 'idle', alert: { alert_kind: 'zzz' } }).alert?.kind).toBe('checkpoint')
  })
})
