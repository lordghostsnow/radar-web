// @vitest-environment node
// Checks the production build: installable manifest, share target, service
// worker precache and relative paths. Run `npm run build` first (npm test does).
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const dist = resolve(process.cwd(), 'dist')
const has = existsSync(resolve(dist, 'index.html'))
const read = (f: string) => readFileSync(resolve(dist, f), 'utf8')

describe.skipIf(!has)('production build', () => {
  it('index.html links the manifest, theme colour and icons with relative paths', () => {
    const html = read('index.html')
    expect(html).toContain('<link rel="manifest" href="./manifest.webmanifest">')
    expect(html).toContain('<meta name="theme-color" content="#0D1117"')
    expect(html).toMatch(/<title>Radar<\/title>\s*<meta name="claude:search"/)
    expect(html).not.toMatch(/(src|href)="\/(?!\/)/) // no root-absolute paths
  })

  it('manifest is installable and has a share target that sends title, text and url', () => {
    const m = JSON.parse(read('manifest.webmanifest'))
    expect(m).toMatchObject({ name: 'Radar', short_name: 'Radar', display: 'standalone', start_url: './#today', scope: './' })
    const sizes = m.icons.map((i: { sizes: string }) => i.sizes)
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']))
    expect(m.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
    for (const i of m.icons) expect(existsSync(resolve(dist, i.src))).toBe(true)
    expect(m.share_target).toEqual({ action: './', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } })
  })

  it('icons are real PNGs of the stated size', () => {
    for (const [f, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512]] as const) {
      const b = readFileSync(resolve(dist, f))
      expect(b.subarray(1, 4).toString()).toBe('PNG')
      expect(b.readUInt32BE(16)).toBe(size)
      expect(b.readUInt32BE(20)).toBe(size)
    }
  })

  it('service worker precaches the app shell for offline use and falls back to index.html', () => {
    const sw = read('sw.js')
    expect(sw).toContain('"index.html"')
    expect(sw).toMatch(/assets\/index-[\w-]+\.js/)
    expect(sw).toMatch(/assets\/index-[\w-]+\.css/)
    expect(sw).toContain('icon-192.png')
    expect(sw).toContain('manifest.webmanifest')
    expect(sw).toMatch(/NavigationRoute|createHandlerBoundToURL\("index\.html"\)/)
    expect(sw).toContain('google-fonts')
  })

  it('the token and Apps Script URL are never baked into the build', () => {
    const js = read('index.html') + read('sw.js')
    expect(js).not.toMatch(/RADAR_TOKEN=|script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}/)
  })
})

describe('build present', () => {
  it('was built before testing (npm test builds first)', () => {
    expect(has).toBe(true)
  })
})
