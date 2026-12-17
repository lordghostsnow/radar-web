import { describe, expect, it } from 'vitest'
import { normalizeConfig, DEFAULT_CONFIG } from '../data/source'
import { postTitle, rowToPost, rowsToPosts, toBool, toDate, toInt, toList, toScoreDetail, toStatus } from './mapping'
import { loadSettings, saveSettings, validateScriptUrl, applyTheme } from './settings'
import { ago, daysSince } from './time'

const row = {
  post_id: 'urn:li:activity:7281234567890123456',
  url: '',
  source: 'search',
  search_query: 'recrute BI',
  author_name: ' Sara ',
  author_headline: 'Talent · Retail group',
  posted_rel: '3 h',
  captured_at: '2026-12-17T08:00:00.000Z',
  lang: 'FR',
  text: 'Nous recrutons un consultant BI\nPower BI, DAX',
  is_hiring: 'VRAI',
  tags: 'Power BI, DAX, ,SQL',
  city: 'Casablanca',
  contact_email: 'rh@exemple.ma',
  score: '87.6',
  score_detail: '{"hiring":25,"skills":30}',
  status: 'KEPT',
  status_at: '',
  notes: '',
  seen_count: '',
}

describe('row mapping', () => {
  it('maps a Sheet row with Sheets-style values', () => {
    const p = rowToPost(row)!
    expect(p.url).toBe('https://www.linkedin.com/feed/update/urn:li:activity:7281234567890123456/')
    expect(p.author_name).toBe('Sara')
    expect(p.lang).toBe('fr')
    expect(p.is_hiring).toBe(true)
    expect(p.tags).toEqual(['Power BI', 'DAX', 'SQL'])
    expect(p.score).toBe(88)
    expect(p.score_detail).toEqual({ hiring: 25, skills: 30 })
    expect(p.status).toBe('kept')
    expect(p.status_at).toBeNull()
    expect(p.seen_count).toBe(1)
    expect(p.source).toBe('search')
  })
  it('drops rows without post_id and clamps bad values', () => {
    expect(rowToPost({ post_id: '' })).toBeNull()
    const p = rowToPost({ post_id: 'x', score: 250, status: 'deleted', source: 'weird', score_detail: '{bad', captured_at: 'not a date' })!
    expect(p.score).toBe(100)
    expect(p.status).toBe('inbox')
    expect(p.source).toBe('feed')
    expect(p.score_detail).toEqual({})
    expect(p.captured_at).toBe(new Date(0).toISOString())
    expect(rowToPost({ post_id: 'y', score: -5 })!.score).toBe(0)
  })
  it('dedupes on post_id, keeping the first row', () => {
    const list = rowsToPosts([row, { ...row, status: 'archived' }, null, 'junk', { post_id: 'b' }])
    expect(list.map((p) => p.post_id)).toEqual(['urn:li:activity:7281234567890123456', 'b'])
    expect(list[0].status).toBe('kept')
    expect(rowsToPosts('not a list')).toEqual([])
    expect(rowsToPosts(undefined)).toEqual([])
  })
  it('converters', () => {
    expect([toBool(true), toBool('TRUE'), toBool('oui'), toBool('1'), toBool('false'), toBool(''), toBool(null)]).toEqual([true, true, true, true, false, false, false])
    expect([toInt('12,6'), toInt(''), toInt('abc', 7), toInt(3.2)]).toEqual([13, 0, 7, 3])
    expect(toDate('')).toBeNull()
    expect(toDate('2026-12-17')).toBe('2026-12-17T00:00:00.000Z')
    expect(toList(['a', ' ', 'b'])).toEqual(['a', 'b'])
    expect(toScoreDetail({ city: 15 })).toEqual({ city: 15 })
    expect(toScoreDetail('[1]')).toEqual([1])
    expect(toStatus('Interview')).toBe('interview')
  })
  it('titles', () => {
    expect(postTitle({ text: 'Hi\n  We are hiring a BI analyst', source: 'feed', url: '' })).toBe('We are hiring a BI analyst')
    expect(postTitle({ text: 'x'.repeat(200), source: 'feed', url: '' })).toHaveLength(108)
    expect(postTitle({ text: '', source: 'share', url: '' })).toBe('Post shared from your phone')
    expect(postTitle({ text: '', source: 'feed', url: '' })).toBe('LinkedIn post')
  })
})

describe('config', () => {
  it('fills defaults and clamps', () => {
    expect(normalizeConfig(null)).toEqual(DEFAULT_CONFIG)
    const c = normalizeConfig({ skills: ['Power BI'], threshold: 140, weights: { hiring: 40 } })
    expect(c.skills).toEqual(['Power BI'])
    expect(c.threshold).toBe(100)
    expect(c.weights.hiring).toBe(40)
    expect(c.weights.skills).toBe(DEFAULT_CONFIG.weights.skills)
    expect(normalizeConfig({ threshold: -3 }).threshold).toBe(0)
  })
})

describe('settings', () => {
  it('validates the Apps Script URL', () => {
    expect(validateScriptUrl('https://script.google.com/macros/s/AKfy123/exec')).toBeNull()
    expect(validateScriptUrl('')).toMatch(/Paste/)
    expect(validateScriptUrl('nope')).toMatch(/not a web address/)
    expect(validateScriptUrl('http://script.google.com/macros/s/a/exec')).toMatch(/https/)
    expect(validateScriptUrl('https://evil.com/macros/s/a/exec')).toMatch(/script.google.com/)
    expect(validateScriptUrl('https://script.google.com/macros/s/a/dev')).toMatch(/exec/)
  })
  it('keeps settings in local storage and survives bad data', () => {
    saveSettings({ mode: 'sheet', scriptUrl: 'u', token: 't', theme: 'light', name: 'Sam' })
    expect(loadSettings()).toEqual({ mode: 'sheet', scriptUrl: 'u', token: 't', theme: 'light', name: 'Sam' })
    localStorage.setItem('radar.settings.v1', '{broken')
    expect(loadSettings().mode).toBe('sample')
  })
  it('applies the theme to the page', () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000">'
    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe('#F4F1EA')
  })
})

describe('time', () => {
  const now = Date.parse('2026-12-17T12:00:00Z')
  it('ago', () => {
    expect(ago(null, now)).toBe('')
    expect(ago('2026-12-17T11:59:50Z', now)).toBe('just now')
    expect(ago('2026-12-17T11:30:00Z', now)).toBe('30 min ago')
    expect(ago('2026-12-17T07:00:00Z', now)).toBe('5 h ago')
    expect(ago('2026-12-16T10:00:00Z', now)).toBe('yesterday')
    expect(ago('2026-12-10T12:00:00Z', now)).toBe('7 days ago')
  })
  it('daysSince', () => {
    expect(daysSince('2026-12-10T12:00:00Z', now)).toBe(7)
    expect(daysSince(null, now)).toBe(Infinity)
  })
})
