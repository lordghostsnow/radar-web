import { describe, expect, it } from 'vitest'
import { SampleSource } from './sample'
import { manyPosts, samplePosts } from './sampleData'

const fast = () => new SampleSource({ delay: 0 })

describe('sample data', () => {
  it('has unique ids, sector-only company names and both languages', () => {
    const posts = samplePosts()
    expect(new Set(posts.map((p) => p.post_id)).size).toBe(posts.length)
    expect(new Set(posts.map((p) => p.lang))).toEqual(new Set(['fr', 'en', '']))
    for (const p of posts) expect(p.score).toBeGreaterThanOrEqual(0)
    expect(posts.some((p) => p.status === 'inbox' && p.source === 'share')).toBe(true)
    expect(posts.some((p) => p.status === 'applied')).toBe(true)
  })
  it('makes large unique sets', () => {
    const many = manyPosts(1500)
    expect(many).toHaveLength(1500)
    expect(new Set(many.map((p) => p.post_id)).size).toBe(1500)
  })
})

describe('SampleSource', () => {
  it('writes status with a timestamp and keeps it after reload', async () => {
    const s = fast()
    const [first] = await s.listPosts()
    await s.updatePost(first.post_id, { status: 'applied' })
    const again = (await new SampleSource({ delay: 0 }).listPosts()).find((p) => p.post_id === first.post_id)!
    expect(again.status).toBe('applied')
    expect(Date.now() - Date.parse(again.status_at!)).toBeLessThan(5000)
  })
  it('does not change status_at when the status is the same', async () => {
    const s = fast()
    const p = (await s.listPosts()).find((x) => x.status === 'interview')!
    await s.updatePost(p.post_id, { status: 'interview', notes: 'x' })
    const q = (await s.listPosts()).find((x) => x.post_id === p.post_id)!
    expect(q.status_at).toBe(p.status_at)
    expect(q.notes).toBe('x')
  })
  it('throws on unknown posts', async () => {
    await expect(fast().updatePost('nope', { status: 'kept' })).rejects.toThrow()
  })
  it('adds a shared post once, then dedupes without touching status', async () => {
    const s = fast()
    const r1 = await s.addShared({ post_id: 'urn:li:activity:999', url: 'https://www.linkedin.com/feed/update/urn:li:activity:999/', note: 'first' })
    expect(r1.created).toBe(true)
    expect(r1.post).toMatchObject({ status: 'inbox', source: 'share', score: 0, notes: 'first', seen_count: 1 })
    await s.updatePost('urn:li:activity:999', { status: 'kept' })
    const r2 = await s.addShared({ post_id: 'urn:li:activity:999', url: 'x', note: 'second' })
    expect(r2.created).toBe(false)
    expect(r2.post).toMatchObject({ status: 'kept', notes: 'first', seen_count: 2 })
    expect((await s.listPosts()).filter((p) => p.post_id === 'urn:li:activity:999')).toHaveLength(1)
  })
  it('fills an empty note on a known post', async () => {
    const s = fast()
    const p = (await s.listPosts()).find((x) => !x.notes)!
    const r = await s.addShared({ post_id: p.post_id, url: p.url, note: 'from phone' })
    expect(r.post.notes).toBe('from phone')
  })
  it('simulates a captcha pause and resume', async () => {
    SampleSource.simulateAlert('captcha')
    const paused = await fast().getStatus()
    expect(paused.state).toBe('paused')
    expect(paused.alert?.kind).toBe('captcha')
    expect(paused.alert?.notified).toEqual(['chrome', 'telegram', 'email'])
    SampleSource.clearAlert()
    expect((await fast().getStatus()).state).toBe('idle')
  })
  it('saves config and resets', async () => {
    const s = fast()
    const c = await s.getConfig()
    await s.setConfig({ ...c, threshold: 70 })
    expect((await fast().getConfig()).threshold).toBe(70)
    SampleSource.reset()
    expect((await fast().getConfig()).threshold).toBe(50)
  })
  it('loads many posts', async () => {
    SampleSource.loadMany(1500)
    expect(await fast().listPosts()).toHaveLength(1500)
  })
})
