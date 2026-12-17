// @vitest-environment node
// The web app's real SheetSource talking to the real Code.gs (run in Node),
// so both sides are checked against each other, not just against mocks.
import { beforeEach, describe, expect, it } from 'vitest'
import { SheetSource } from '../src/data/sheet'
import { parseLinkedInUrl } from '../src/lib/linkedin'
import { loadGas, type Gas } from './gas'

let gas: Gas
let token: string
let app: SheetSource

function fetchToGas(g: Gas): typeof fetch {
  return (async (_url: string | URL | Request, init?: RequestInit) => {
    const out = g.ctx.doPost({ postData: { contents: String(init?.body) } })
    return new Response(out.content, { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
}

beforeEach(() => {
  gas = loadGas()
  token = gas.ctx.setup()
  app = new SheetSource('https://script.google.com/macros/s/X/exec', token, fetchToGas(gas))
})

describe('web app <-> Apps Script', () => {
  it('reads what the extension wrote, writes statuses back, and keeps them on the next sweep', async () => {
    gas.post({ action: 'upsertPosts', token, posts: [
      { post_id: 'urn:li:activity:1', text: 'Nous recrutons\nPower BI', score: 90, tags: ['Power BI'], score_detail: { hiring: 25 }, lang: 'fr', is_hiring: true },
      { post_id: 'urn:li:activity:2', text: 'Hiring a data engineer', score: 60, lang: 'en' },
    ] })
    let posts = await app.listPosts()
    expect(posts.map((p) => p.post_id)).toEqual(['urn:li:activity:1', 'urn:li:activity:2'])
    expect(posts[0]).toMatchObject({ status: 'inbox', tags: ['Power BI'], score_detail: { hiring: 25 }, is_hiring: true, lang: 'fr' })

    await app.updatePost('urn:li:activity:1', { status: 'applied' })
    await app.updatePost('urn:li:activity:1', { notes: 'CV sent' })
    await app.updatePost('urn:li:activity:2', { status: 'archived' })

    // Next extension session sees the same posts again.
    gas.post({ action: 'upsertPosts', token, posts: [{ post_id: 'urn:li:activity:1', text: 'other', score: 10 }, { post_id: 'urn:li:activity:2' }] })
    posts = await app.listPosts()
    expect(posts).toHaveLength(1) // archived is left out
    expect(posts[0]).toMatchObject({ status: 'applied', notes: 'CV sent', seen_count: 2, score: 90 })
  })

  it('a link shared from the phone with tracking params lands once, as the same post the extension saw', async () => {
    gas.post({ action: 'upsertPosts', token, posts: [{ post_id: 'urn:li:activity:7281234567890123456', text: 'Recrutement BI', score: 80 }] })
    const shared = parseLinkedInUrl('https://www.linkedin.com/posts/x_y-activity-7281234567890123456-Ab?utm_source=share&utm_medium=member_android')!
    const r = await app.addShared({ post_id: shared.post_id, url: shared.url, note: 'Seen on my phone' })
    expect(r.created).toBe(false)
    expect(r.post).toMatchObject({ text: 'Recrutement BI', notes: 'Seen on my phone', status: 'inbox' })
    const fresh = parseLinkedInUrl('https://lnkd.in/gAbC123')!
    const r2 = await app.addShared({ post_id: fresh.post_id, url: fresh.url, note: '' })
    expect(r2.created).toBe(true)
    expect(r2.post.source).toBe('share')
    expect(await app.listPosts()).toHaveLength(2)
  })

  it('config round trip', async () => {
    const c = await app.getConfig()
    expect(c.threshold).toBe(50) // defaults when the tab is empty
    await app.setConfig({ ...c, skills: ['Power BI', 'Databricks'], threshold: 65 })
    expect(await app.getConfig()).toMatchObject({ skills: ['Power BI', 'Databricks'], threshold: 65 })
  })

  it('captcha pause shows in the app and clears on resume', async () => {
    gas.post({ action: 'alert', token, entry: { type: 'alert', alert_kind: 'captcha', page_path: '/checkpoint/challenge', notified: ['chrome'], posts_read: 40, posts_sent: 2 } })
    const s = await app.getStatus()
    expect(s.state).toBe('paused')
    expect(s.alert).toMatchObject({ kind: 'captcha', page_path: '/checkpoint/challenge', posts_read: 40, posts_sent: 2 })
    expect(s.alert?.notified).toContain('chrome')
    gas.post({ action: 'log', token, entry: { type: 'resume' } })
    expect((await app.getStatus()).state).toBe('idle')
  })

  it('a wrong token is reported as such', async () => {
    const bad = new SheetSource('https://script.google.com/macros/s/X/exec', 'wrong', fetchToGas(gas))
    await expect(bad.listPosts()).rejects.toMatchObject({ code: 'unauthorized' })
  })
})
