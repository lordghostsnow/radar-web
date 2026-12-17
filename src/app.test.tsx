import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { SampleSource } from './data/sample'
import { saveSettings } from './lib/settings'
import { setScreenWidth } from './test/setup'
import { save } from './lib/storage'
import { samplePosts } from './data/sampleData'

const PHONE = 390
const DESKTOP = 1280

function goTo(hash: string) {
  act(() => {
    location.hash = hash
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

async function renderApp(opts: { width?: number; hash?: string; search?: string } = {}) {
  setScreenWidth(opts.width ?? PHONE)
  history.replaceState(null, '', `/${opts.search ?? ''}${opts.hash ? '#' + opts.hash : ''}`)
  const user = userEvent.setup()
  const utils = render(<App />)
  return { user, ...utils }
}

const firstInboxTitle = 'Nous recrutons un(e) Consultant(e) BI Power BI / Databricks pour renforcer notre équipe data à Casablanca.'

describe('phone layout', () => {
  it('opens on Today with bottom tabs, the Morning five and the sample-data note', async () => {
    await renderApp()
    expect(await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening)/ })).toBeInTheDocument()
    const nav = screen.getAllByRole('navigation', { name: 'Main' })
    expect(nav.length).toBeGreaterThan(0)
    expect(screen.getByTestId('sample-note')).toBeInTheDocument()
    const five = await screen.findByTestId('morning-five')
    await waitFor(() => expect(within(five).getAllByRole('button').length).toBeGreaterThan(0))
    expect(within(five).getAllByRole('button').length).toBeLessThanOrEqual(5)
    // Top score first.
    expect(within(five).getAllByRole('button')[0]).toHaveTextContent(firstInboxTitle)
    expect(screen.getByTestId('follow-ups')).toHaveTextContent('Développeur BI')
  })

  it('opens a post full screen, keeps it, and can undo', async () => {
    const { user } = await renderApp({ hash: 'inbox' })
    const list = await screen.findByTestId('inbox-list')
    await waitFor(() => expect(within(list).getAllByRole('button').length).toBeGreaterThan(3))
    expect(screen.getByTestId('inbox-count')).toHaveTextContent('9 to sort')
    await user.click(within(list).getByText(firstInboxTitle))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('recrutement@exemple.ma')).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /Write email/ })).toHaveAttribute('href', expect.stringMatching(/^mailto:recrutement@exemple\.ma\?subject=/))
    expect(within(dialog).getByRole('link', { name: /Open on LinkedIn/ })).toHaveAttribute('href', 'https://www.linkedin.com/feed/update/urn:li:activity:7281234567890123456/')
    await user.click(within(dialog).getByRole('button', { name: /Keep/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Kept, moved to Pipeline')).toBeInTheDocument()
    expect(screen.getByTestId('inbox-count')).toHaveTextContent('8 to sort')
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(screen.getByTestId('inbox-count')).toHaveTextContent('9 to sort'))
    // And it stayed that way in storage.
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('radar.sample.posts.v1')!) as { post_id: string; status: string }[]
      expect(stored.find((p) => p.post_id === 'urn:li:activity:7281234567890123456')!.status).toBe('inbox')
    })
  })

  it('closes the post with Back and with Escape', async () => {
    const { user } = await renderApp({ hash: 'inbox' })
    const list = await screen.findByTestId('inbox-list')
    await waitFor(() => expect(within(list).getAllByRole('button').length).toBeGreaterThan(3))
    await user.click(within(list).getByText(firstInboxTitle))
    await user.click(screen.getByRole('button', { name: /Back/ }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(within(list).getByText(firstInboxTitle))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('searches and filters', async () => {
    const { user } = await renderApp({ hash: 'inbox' })
    const list = await screen.findByTestId('inbox-list')
    await waitFor(() => expect(within(list).getAllByRole('button').length).toBeGreaterThan(3))
    await user.type(screen.getByLabelText('Search posts'), 'databricks casablanca')
    expect(screen.getByTestId('inbox-count')).toHaveTextContent('2 of 9')
    await user.clear(screen.getByLabelText('Search posts'))
    await user.click(screen.getByRole('button', { name: 'Shared from phone' }))
    expect(screen.getByTestId('inbox-count')).toHaveTextContent('1 of 9')
    expect(within(list).getByText('Post shared from your phone')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'English' }))
    await user.type(screen.getByLabelText('Search posts'), 'zzzz')
    expect(screen.getByTestId('no-match')).toBeInTheDocument()
    await user.click(within(screen.getByTestId('no-match')).getByRole('button', { name: 'Clear' }))
    expect(screen.getByTestId('inbox-count')).toHaveTextContent('9 to sort')
  })

  it('saves a note when the field loses focus', async () => {
    const { user } = await renderApp({ hash: 'inbox' })
    const list = await screen.findByTestId('inbox-list')
    await waitFor(() => expect(within(list).getAllByRole('button').length).toBeGreaterThan(3))
    await user.click(within(list).getByText(firstInboxTitle))
    const notes = screen.getByLabelText('Your notes')
    await user.type(notes, 'Call Salma on Monday')
    await user.tab()
    expect(await screen.findByText('Note saved')).toBeInTheDocument()
    const stored = JSON.parse(localStorage.getItem('radar.sample.posts.v1')!) as { post_id: string; notes: string }[]
    expect(stored.find((p) => p.post_id === 'urn:li:activity:7281234567890123456')!.notes).toBe('Call Salma on Monday')
  })
})

describe('desktop layout', () => {
  it('shows the list and the selected post side by side, with a side nav', async () => {
    await renderApp({ width: DESKTOP, hash: 'inbox' })
    expect(await screen.findByTestId('post-detail')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Main' })).toBeInTheDocument()
    expect(screen.getByTestId('post-detail')).toHaveTextContent(firstInboxTitle)
  })

  it('J/K move, G keeps, A archives, O opens LinkedIn', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const { user } = await renderApp({ width: DESKTOP, hash: 'inbox' })
    await screen.findByTestId('post-detail')
    const title = () => screen.getByTestId('post-detail').querySelector('h2')!.textContent
    const first = title()
    await user.keyboard('j')
    const second = title()
    expect(second).not.toBe(first)
    await user.keyboard('k')
    expect(title()).toBe(first)
    await user.keyboard('g')
    expect(await screen.findByText('Kept, moved to Pipeline')).toBeInTheDocument()
    expect(title()).toBe(second) // moved on to the next post
    await user.keyboard('a')
    expect(await screen.findByText('Archived')).toBeInTheDocument()
    expect(screen.getByTestId('inbox-count')).toHaveTextContent('7 to sort')
    await user.keyboard('o')
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/www\.linkedin\.com\//), '_blank', 'noopener')
  })

  it('does not trigger shortcuts while typing in search', async () => {
    const { user } = await renderApp({ width: DESKTOP, hash: 'inbox' })
    await screen.findByTestId('post-detail')
    await user.type(screen.getByLabelText('Search posts'), 'ga')
    expect(screen.queryByText('Kept, moved to Pipeline')).not.toBeInTheDocument()
    expect(screen.queryByText('Archived')).not.toBeInTheDocument()
  })

  it('switching from desktop to phone width moves the detail into a full-screen sheet', async () => {
    const { user } = await renderApp({ width: DESKTOP, hash: 'inbox' })
    await screen.findByTestId('post-detail')
    act(() => setScreenWidth(PHONE))
    expect(screen.queryByTestId('post-detail')).not.toBeInTheDocument()
    await user.click(within(screen.getByTestId('inbox-list')).getByText(firstInboxTitle))
    expect(within(screen.getByRole('dialog')).getByTestId('post-detail')).toBeInTheDocument()
  })
})

describe('your name', () => {
  it('greets without a name until one is set in Settings, then uses it in the greeting and email sign-off', async () => {
    const { user } = await renderApp()
    expect(await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening)$/ })).toBeInTheDocument()
    goTo('config')
    await user.type(await screen.findByLabelText(/Your first name/), 'Sam')
    expect(JSON.parse(localStorage.getItem('radar.settings.v1')!).name).toBe('Sam')
    goTo('today')
    expect(await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening), Sam$/ })).toBeInTheDocument()
  })
})

describe('theme switch', () => {
  it('switches between Signal and Morning Paper and remembers the choice', async () => {
    document.head.innerHTML = '<meta name="theme-color" content="#0D1117">'
    const { user, unmount } = await renderApp()
    await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening)/ })
    expect(document.documentElement.dataset.theme).toBe('dark')
    await user.click(screen.getAllByTestId('theme-toggle')[0])
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe('#F4F1EA')
    expect(JSON.parse(localStorage.getItem('radar.settings.v1')!).theme).toBe('light')
    unmount()
    await renderApp()
    await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening)/ })
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(screen.getAllByTestId('theme-toggle')[0]).toHaveAccessibleName(/dark look/)
  })
  it('can also be set from Settings', async () => {
    const { user } = await renderApp({ hash: 'config' })
    await user.click(await screen.findByRole('radio', { name: /Morning Paper/ }))
    expect(document.documentElement.dataset.theme).toBe('light')
    await user.click(screen.getByRole('radio', { name: /Signal/ }))
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})

describe('captcha pause', () => {
  it('shows a red banner on every screen while the extension is paused', async () => {
    SampleSource.simulateAlert('captcha')
    await renderApp({ width: DESKTOP })
    const banner = await screen.findByTestId('alert-banner')
    expect(banner).toHaveAttribute('role', 'alert')
    expect(banner).toHaveTextContent('Radar is paused: Captcha on LinkedIn')
    expect(banner).toHaveTextContent('/checkpoint/challenge')
    expect(banner).toHaveTextContent('96 posts read, 4 sent')
    expect(banner).toHaveTextContent('press Resume in the extension')
    expect(banner).toHaveTextContent('Alert sent by Chrome, Telegram, email.')
    expect(screen.getAllByTestId('ext-chip')[0]).toHaveTextContent('Radar paused')
    for (const h of ['inbox', 'pipeline', 'config']) {
      goTo(h)
      expect(screen.getByTestId('alert-banner')).toBeInTheDocument()
    }
  })

  it('appears and clears from the sample tools, with no page reload', async () => {
    const { user } = await renderApp({ hash: 'config' })
    await screen.findByRole('heading', { name: 'Settings' })
    expect(screen.queryByTestId('alert-banner')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simulate verification page' }))
    expect(await screen.findByTestId('alert-banner')).toHaveTextContent('LinkedIn verification page')
    await user.click(screen.getByRole('button', { name: 'Resume' }))
    await waitFor(() => expect(screen.queryByTestId('alert-banner')).not.toBeInTheDocument())
    expect(screen.getAllByTestId('ext-chip')[0]).toHaveTextContent('Extension idle')
  })

  it('shows the paused dot in the phone header', async () => {
    SampleSource.simulateAlert('captcha')
    await renderApp()
    await screen.findByTestId('alert-banner')
    expect(screen.getByRole('link', { name: /Extension status/ })).toHaveTextContent('Radar paused')
  })
})

describe('empty, error and large data', () => {
  it('empty Sheet: Inbox zero, an empty Morning five and empty columns', async () => {
    save('sample.posts.v1', [])
    await renderApp()
    expect(await screen.findByText(/No strong new post/)).toBeInTheDocument()
    goTo('inbox')
    expect(await screen.findByTestId('inbox-zero')).toBeInTheDocument()
    goTo('pipeline')
    expect(await screen.findAllByText('Drop a card here')).toHaveLength(5)
  })

  it('Sheet mode with no URL asks for setup instead of crashing', async () => {
    saveSettings({ mode: 'sheet', scriptUrl: '', token: '', theme: 'dark', name: '' })
    await renderApp({ hash: 'inbox' })
    const err = await screen.findByTestId('load-error')
    expect(err).toHaveTextContent('Add your Apps Script URL and token in Settings.')
    expect(within(err).getByRole('link', { name: 'Check settings' })).toHaveAttribute('href', '#config')
  })

  it('Sheet unreachable: shows the error and retries', async () => {
    saveSettings({ mode: 'sheet', scriptUrl: 'https://script.google.com/macros/s/X/exec', token: 't', theme: 'dark', name: '' })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    const { user } = await renderApp({ hash: 'inbox' })
    const err = await screen.findByTestId('load-error')
    expect(err).toHaveTextContent('Could not reach the Sheet (Failed to fetch)')
    const callsBefore = fetchMock.mock.calls.length
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true, data: [{ post_id: 'urn:li:activity:1', text: 'Back online post', status: 'inbox' }] })))
    await user.click(within(err).getByRole('button', { name: /Try again/ }))
    expect(await screen.findByText('Back online post')).toBeInTheDocument()
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore)
    fetchMock.mockRestore()
  })

  it('Sheet unreachable with a saved copy: shows the saved posts and says so', async () => {
    saveSettings({ mode: 'sheet', scriptUrl: 'https://script.google.com/macros/s/X/exec', token: 't', theme: 'dark', name: '' })
    save('sheet.cache.v1', { at: new Date(Date.now() - 3 * 3600000).toISOString(), posts: samplePosts() })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'))
    await renderApp({ hash: 'inbox' })
    expect(await screen.findByTestId('cached-banner')).toHaveTextContent('saved 3 h ago')
    expect(screen.getByTestId('inbox-count')).toHaveTextContent('9 to sort')
    fetchMock.mockRestore()
  })

  it('a refused token is explained', async () => {
    saveSettings({ mode: 'sheet', scriptUrl: 'https://script.google.com/macros/s/X/exec', token: 'bad', theme: 'dark', name: '' })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ ok: false, error: 'unauthorized' })))
    await renderApp({ hash: 'inbox' })
    expect(await screen.findByTestId('load-error')).toHaveTextContent('The token was refused')
    expect(screen.getAllByTestId('ext-chip').length + screen.getAllByRole('link', { name: /Extension status/ }).length).toBeGreaterThan(0)
    fetchMock.mockRestore()
  })

  it('a failed status write puts the post back and says it was not saved', async () => {
    saveSettings({ mode: 'sheet', scriptUrl: 'https://script.google.com/macros/s/X/exec', token: 't', theme: 'dark', name: '' })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_u, init) => {
      const body = JSON.parse(String(init?.body))
      if (body.action === 'listPosts') return new Response(JSON.stringify({ ok: true, data: [{ post_id: 'p1', text: 'Only post here', status: 'inbox', score: 70 }] }))
      if (body.action === 'updateStatus') return new Response(JSON.stringify({ ok: false, error: 'Sheet is busy' }))
      return new Response(JSON.stringify({ ok: true, data: {} }))
    })
    const { user } = await renderApp({ width: DESKTOP, hash: 'inbox' })
    await screen.findByTestId('post-detail')
    await user.click(within(screen.getByTestId('detail-actions')).getByRole('button', { name: /Keep/ }))
    expect(await screen.findByText('Not saved: Sheet is busy')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('inbox-count')).toHaveTextContent('1 to sort'))
    fetchMock.mockRestore()
  })

  it('1,500 posts: the Inbox shows them 50 at a time and stays usable', async () => {
    SampleSource.loadMany(1500)
    const { user } = await renderApp({ hash: 'inbox' })
    const list = await screen.findByTestId('inbox-list')
    await waitFor(() => expect(within(list).getAllByRole('button').length).toBeGreaterThan(10))
    const total = Number(screen.getByTestId('inbox-count').textContent!.match(/\d+/)![0])
    expect(total).toBeGreaterThan(100)
    expect(list.querySelectorAll('[data-post-id]')).toHaveLength(50)
    const t0 = performance.now()
    await user.click(within(list).getByRole('button', { name: /Show 50 more/ }))
    expect(list.querySelectorAll('[data-post-id]')).toHaveLength(100)
    expect(performance.now() - t0).toBeLessThan(2000)
    goTo('pipeline')
    expect(await screen.findByTestId('board')).toBeInTheDocument()
    expect(screen.getAllByTestId('pipeline-card').length).toBeGreaterThan(500)
  })
})

describe('share from Android', () => {
  const linkWithTracking = 'https://www.linkedin.com/posts/salma-b_recrutement-activity-7299999999999999999-AbCd?utm_source=share&utm_medium=member_android'

  it('a link inside the shared text lands in the Inbox once, and the address bar is cleaned', async () => {
    const search = '?title=&text=' + encodeURIComponent(`Découvrez cette publication ${linkWithTracking}`) + '&url='
    const { user } = await renderApp({ search })
    const preview = await screen.findByTestId('share-preview')
    expect(preview).toHaveTextContent('https://www.linkedin.com/feed/update/urn:li:activity:7299999999999999999/')
    expect(location.search).toBe('')
    expect(location.hash).toBe('#share')
    expect(screen.getByLabelText(/Note/)).toHaveValue('Découvrez cette publication')
    await user.click(screen.getByRole('button', { name: 'Add to Inbox' }))
    expect(await screen.findByTestId('share-done')).toHaveTextContent('Added to your Inbox.')
    goTo('inbox')
    await waitFor(() => expect(screen.getByTestId('inbox-count')).toHaveTextContent('10 to sort'))
  })

  it('sharing the same post again does not make a duplicate', async () => {
    const id = 'urn:li:activity:7281234567890123456' // already in the sample Inbox
    const { user } = await renderApp({ search: '?url=' + encodeURIComponent('https://fr.linkedin.com/posts/x-activity-7281234567890123456-zz?trk=public') })
    expect(await screen.findByTestId('share-exists')).toHaveTextContent('Already in Radar as Inbox')
    await user.click(screen.getByRole('button', { name: 'Add to Inbox' }))
    expect(await screen.findByTestId('share-done')).toHaveTextContent('Nothing was duplicated')
    const stored = JSON.parse(localStorage.getItem('radar.sample.posts.v1')!) as { post_id: string }[]
    expect(stored.filter((p) => p.post_id === id)).toHaveLength(1)
  })

  it('a share with no LinkedIn link says so and lets you paste one', async () => {
    const { user } = await renderApp({ search: '?text=' + encodeURIComponent('just some words https://example.com/x') })
    expect(await screen.findByTestId('share-no-link')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add to Inbox' })).toBeDisabled()
    await user.type(screen.getByLabelText('LinkedIn link'), 'https://example.com/nope')
    expect(screen.getByText('That is not a LinkedIn link.')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('LinkedIn link'))
    await user.type(screen.getByLabelText('LinkedIn link'), 'https://www.linkedin.com/jobs/view/4012345678/?refId=x')
    expect(screen.getByTestId('share-preview')).toHaveTextContent('LinkedIn job')
    await user.click(screen.getByRole('button', { name: 'Add to Inbox' }))
    expect(await screen.findByTestId('share-done')).toHaveTextContent('Added to your Inbox.')
  })

  it('reloading after a share does not add it twice', async () => {
    const search = '?url=' + encodeURIComponent(linkWithTracking)
    const first = await renderApp({ search })
    await first.user.click(await screen.findByRole('button', { name: 'Add to Inbox' }))
    await screen.findByTestId('share-done')
    first.unmount()
    // Reload: the query string was removed, so nothing is shared again.
    render(<App />)
    expect(await screen.findByTestId('share-view')).toBeInTheDocument()
    expect(screen.queryByTestId('share-preview')).not.toBeInTheDocument()
  })
})

describe('pipeline', () => {
  it('shows columns with counts, a follow-up flag, and moves a card with its menu', async () => {
    const { user } = await renderApp({ hash: 'pipeline' })
    const applied = await screen.findByTestId('column-applied')
    await waitFor(() => expect(within(applied).getAllByTestId('pipeline-card')).toHaveLength(2))
    expect(within(applied).getByText('Follow up')).toBeInTheDocument()
    expect(within(screen.getByTestId('column-interview')).getAllByTestId('pipeline-card')).toHaveLength(1)
    const card = within(applied).getAllByTestId('pipeline-card').find((c) => c.textContent!.includes('Développeur BI'))!
    await user.selectOptions(within(card).getByRole('combobox'), 'interview')
    await waitFor(() => expect(within(screen.getByTestId('column-interview')).getAllByTestId('pipeline-card')).toHaveLength(2))
    expect(await screen.findByText('Moved to Interview')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(within(screen.getByTestId('column-applied')).getAllByTestId('pipeline-card')).toHaveLength(2))
  })

  it('opens a card and changes status from its detail', async () => {
    const { user } = await renderApp({ hash: 'pipeline', width: DESKTOP })
    const kept = await screen.findByTestId('column-kept')
    await waitFor(() => expect(within(kept).getAllByTestId('pipeline-card')).toHaveLength(1))
    await user.click(within(kept).getByRole('button', { name: /^Nous recrutons un Expert/ }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Change status'), 'applied')
    await waitFor(() => expect(within(screen.getByTestId('column-applied')).getAllByTestId('pipeline-card')).toHaveLength(3))
  })

  it('lists archived posts and lets you bring one back', async () => {
    const { user } = await renderApp({ hash: 'inbox', width: DESKTOP })
    await screen.findByTestId('post-detail')
    await user.keyboard('a')
    goTo('pipeline')
    await user.click(await screen.findByText('Archived (1)'))
    await user.click(screen.getByText(firstInboxTitle))
    await user.selectOptions(within(screen.getByRole('dialog')).getByLabelText('Change status'), 'inbox')
    await waitFor(() => expect(screen.queryByText('Archived (1)')).not.toBeInTheDocument())
  })
})

describe('settings', () => {
  it('checks the Apps Script URL and token before saving', async () => {
    const { user } = await renderApp({ hash: 'config' })
    await user.click(await screen.findByRole('radio', { name: 'My Google Sheet' }))
    await user.type(screen.getByLabelText('Apps Script web app URL'), 'https://script.google.com/macros/s/abc/dev')
    expect(screen.getByText('Use the deployment URL that ends in /exec (not /dev).')).toBeInTheDocument()
    expect(screen.getByLabelText('Apps Script web app URL')).toHaveAttribute('aria-invalid', 'true')
    await user.clear(screen.getByLabelText('Apps Script web app URL'))
    await user.type(screen.getByLabelText('Apps Script web app URL'), 'https://script.google.com/macros/s/abc/exec')
    await user.click(screen.getByRole('button', { name: 'Test and save' }))
    expect(await screen.findByTestId('conn-msg')).toHaveTextContent('Paste the token')
    expect(screen.getByLabelText('Token')).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Show token' }))
    expect(screen.getByLabelText('Token')).toHaveAttribute('type', 'text')
  })

  it('saves the connection only after the Sheet answers', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, error: 'unauthorized' })))
    const { user } = await renderApp({ hash: 'config' })
    await user.click(await screen.findByRole('radio', { name: 'My Google Sheet' }))
    await user.type(screen.getByLabelText('Apps Script web app URL'), 'https://script.google.com/macros/s/abc/exec')
    await user.type(screen.getByLabelText('Token'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Test and save' }))
    expect(await screen.findByTestId('conn-msg')).toHaveTextContent('The token was refused')
    expect(JSON.parse(localStorage.getItem('radar.settings.v1') ?? '{"mode":"sample"}').mode).toBe('sample')
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ ok: true, data: {} })))
    await user.click(screen.getByRole('button', { name: 'Test and save' }))
    expect(await screen.findByText(/Connected/)).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('radar.settings.v1')!)).toMatchObject({ mode: 'sheet', scriptUrl: 'https://script.google.com/macros/s/abc/exec', token: 'wrong' })
    fetchMock.mockRestore()
  })

  it('edits keywords and saves them', async () => {
    const { user } = await renderApp({ hash: 'config' })
    const skills = await screen.findByTestId('chips-your-skills')
    const save = screen.getByRole('button', { name: /Save keywords/ })
    await waitFor(() => expect(within(skills).getAllByRole('button', { name: /Remove/ }).length).toBeGreaterThan(2))
    expect(save).toBeDisabled()
    await user.type(within(skills).getByRole('textbox'), 'Microsoft Fabric, Qlik{Enter}')
    expect(within(skills).getByText('Qlik')).toBeInTheDocument()
    await user.type(within(skills).getByRole('textbox'), 'qlik{Enter}') // no duplicate, any case
    expect(within(skills).getAllByText(/^Qlik$/i)).toHaveLength(1)
    await user.click(within(skills).getByRole('button', { name: 'Remove Qlik' }))
    expect(within(skills).queryByText('Qlik')).not.toBeInTheDocument()
    expect(save).toBeEnabled()
    await user.click(save)
    expect(await screen.findByText(/Keywords saved/)).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('radar.sample.config.v1')!).skills).toContain('Microsoft Fabric')
  })

  it('keeps keyword edits made before the saved keywords finish loading', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const real = SampleSource.prototype.getConfig
    const loads: Promise<unknown>[] = []
    const spy = vi.spyOn(SampleSource.prototype, 'getConfig').mockImplementation(function (this: SampleSource) {
      const p = gate.then(() => real.call(this))
      loads.push(p)
      return p
    })
    try {
      const { user } = await renderApp({ hash: 'config' })
      const skills = await screen.findByTestId('chips-your-skills')
      await user.type(within(skills).getByRole('textbox'), 'Qlik{Enter}')
      expect(within(skills).getByText('Qlik')).toBeInTheDocument()
      expect(loads.length).toBeGreaterThan(0)
      await act(async () => {
        release()
        await Promise.all(loads)
        await new Promise((r) => setTimeout(r, 0))
      })
      expect(within(skills).getByText('Qlik')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Save keywords/ })).toBeEnabled()
    } finally {
      spy.mockRestore()
    }
  })

  it('reset and large-data tools rebuild the data', async () => {
    const { user } = await renderApp({ hash: 'config' })
    await user.click(await screen.findByRole('button', { name: 'Load 1,500 posts' }))
    goTo('inbox')
    await waitFor(() => expect(Number(screen.getByTestId('inbox-count').textContent!.match(/\d+/)![0])).toBeGreaterThan(100))
    goTo('config')
    await user.click(await screen.findByRole('button', { name: 'Reset sample data' }))
    goTo('inbox')
    await waitFor(() => expect(screen.getByTestId('inbox-count')).toHaveTextContent('9 to sort'))
  })
})

describe('routes', () => {
  it('unknown hashes fall back to Today, and #settings is not used', async () => {
    await renderApp({ hash: 'nowhere' })
    expect(await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening)/ })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Settings/ })[0]).toHaveAttribute('href', '#config')
  })
})
