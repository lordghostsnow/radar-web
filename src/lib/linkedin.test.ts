import { describe, expect, it } from 'vitest'
import { canonicalPostUrl, findLinkedInUrl, parseLinkedInUrl, parseShare, parseShareParams } from './linkedin'

describe('findLinkedInUrl', () => {
  it('prefers the url field, then text, then title', () => {
    expect(findLinkedInUrl('https://www.linkedin.com/posts/a', 'https://www.linkedin.com/posts/b')).toBe('https://www.linkedin.com/posts/a')
    expect(findLinkedInUrl('', 'see https://www.linkedin.com/posts/b', 'x')).toBe('https://www.linkedin.com/posts/b')
    expect(findLinkedInUrl(null, undefined, 'title https://lnkd.in/abc')).toBe('https://lnkd.in/abc')
  })
  it('finds a link inside LinkedIn app share text and trims trailing punctuation', () => {
    const text = 'Découvrez cette publication de Sara : https://www.linkedin.com/posts/sara-x_recrutement-activity-7281234567890123456-AbCd?utm_source=share&utm_medium=member_android.'
    expect(findLinkedInUrl('', text)).toBe('https://www.linkedin.com/posts/sara-x_recrutement-activity-7281234567890123456-AbCd?utm_source=share&utm_medium=member_android')
  })
  it('skips links that are not LinkedIn', () => {
    expect(findLinkedInUrl('https://example.com/x', 'https://evil-linkedin.com/posts/1 and https://fr.linkedin.com/posts/ok')).toBe('https://fr.linkedin.com/posts/ok')
    expect(findLinkedInUrl('https://linkedin.com.evil.io/x')).toBeNull()
    expect(findLinkedInUrl('no link here')).toBeNull()
    expect(findLinkedInUrl()).toBeNull()
  })
})

describe('parseLinkedInUrl', () => {
  it('turns a /posts/ slug with tracking params into the canonical urn link', () => {
    const r = parseLinkedInUrl('https://www.linkedin.com/posts/sara-x_recrutement-activity-7281234567890123456-AbCd?utm_source=share&utm_medium=member_android&rcm=ACoAA')
    expect(r).toEqual({
      post_id: 'urn:li:activity:7281234567890123456',
      url: 'https://www.linkedin.com/feed/update/urn:li:activity:7281234567890123456/',
      kind: 'post',
    })
  })
  it('reads feed/update urn links, plain and URL-encoded', () => {
    expect(parseLinkedInUrl('https://www.linkedin.com/feed/update/urn:li:activity:7281234567890123456/?trk=x')?.post_id).toBe('urn:li:activity:7281234567890123456')
    expect(parseLinkedInUrl('https://www.linkedin.com/feed/update/urn%3Ali%3AugcPost%3A7290000000000000001')?.post_id).toBe('urn:li:ugcPost:7290000000000000001')
    expect(parseLinkedInUrl('https://linkedin.com/feed/update/urn:li:share:7290000000000000002')?.post_id).toBe('urn:li:share:7290000000000000002')
  })
  it('keeps ugcPost casing from slugs', () => {
    expect(parseLinkedInUrl('https://www.linkedin.com/posts/x_y-ugcpost-7290000000000000003-zz')?.post_id).toBe('urn:li:ugcPost:7290000000000000003')
  })
  it('gives the same id for the same post shared twice with different tracking', () => {
    const a = parseLinkedInUrl('https://www.linkedin.com/posts/a_b-activity-7281234567890123456-AAAA?utm_source=share')
    const b = parseLinkedInUrl('https://fr.linkedin.com/posts/a_b-activity-7281234567890123456-BBBB?trk=public_post')
    expect(a?.post_id).toBe(b?.post_id)
  })
  it('handles job links and currentJobId searches', () => {
    expect(parseLinkedInUrl('https://www.linkedin.com/jobs/view/4012345678/?refId=abc')).toEqual({ post_id: 'job:4012345678', url: 'https://www.linkedin.com/jobs/view/4012345678/', kind: 'job' })
    expect(parseLinkedInUrl('https://www.linkedin.com/jobs/view/data-analyst-at-x-4012345679')?.post_id).toBe('job:4012345679')
    expect(parseLinkedInUrl('https://www.linkedin.com/jobs/search/?currentJobId=4012345670&keywords=bi')?.post_id).toBe('job:4012345670')
  })
  it('handles lnkd.in short links and other pages', () => {
    expect(parseLinkedInUrl('https://lnkd.in/eXyZ12?trk=1')).toEqual({ post_id: 'url:https://lnkd.in/eXyZ12', url: 'https://lnkd.in/eXyZ12', kind: 'short' })
    expect(parseLinkedInUrl('https://www.linkedin.com/company/acme/?utm=1')).toEqual({ post_id: 'url:https://www.linkedin.com/company/acme/', url: 'https://www.linkedin.com/company/acme/', kind: 'other' })
  })
  it('refuses anything that is not LinkedIn', () => {
    expect(parseLinkedInUrl('https://example.com/feed/update/urn:li:activity:7281234567890123456')).toBeNull()
    expect(parseLinkedInUrl('javascript:alert(1)')).toBeNull()
    expect(parseLinkedInUrl('not a url')).toBeNull()
    expect(parseLinkedInUrl('')).toBeNull()
  })
})

describe('share params', () => {
  it('reads Web Share Target query strings', () => {
    expect(parseShareParams('?title=Hi&text=see%20https%3A%2F%2Flnkd.in%2Fa&url=')).toEqual({ title: 'Hi', text: 'see https://lnkd.in/a', url: '' })
    expect(parseShareParams('')).toBeNull()
    expect(parseShareParams('?foo=1')).toBeNull()
  })
  it('parses what Android sends from the LinkedIn app (link in text)', () => {
    const p = parseShareParams('?title=&text=' + encodeURIComponent('Check this https://www.linkedin.com/posts/a_b-activity-7281234567890123456-x?utm_source=share&utm_medium=member_android') + '&url=')!
    expect(parseShare(p)?.post_id).toBe('urn:li:activity:7281234567890123456')
  })
  it('canonical urls', () => {
    expect(canonicalPostUrl('job:1')).toBe('https://www.linkedin.com/jobs/view/1/')
    expect(canonicalPostUrl('url:https://lnkd.in/x')).toBe('https://lnkd.in/x')
    expect(canonicalPostUrl('weird')).toBe('')
  })
})
