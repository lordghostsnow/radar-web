// @vitest-environment node
// Checks the Android (Capacitor) wrapper: bundled web app, share menu entry,
// no extra permissions, and no signing key in the repository.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import config from '../capacitor.config'

const root = process.cwd()
const read = (f: string) => readFileSync(resolve(root, f), 'utf8')
const manifest = read('android/app/src/main/AndroidManifest.xml')

describe('Android app', () => {
  it('bundles the Vite build and uses one app id everywhere', () => {
    expect(config.webDir).toBe('dist')
    expect(config.appName).toBe('Radar')
    expect(read('android/app/build.gradle')).toContain(`applicationId "${config.appId}"`)
  })

  it('appears in the Android share menu for shared text and links', () => {
    expect(manifest).toMatch(/<action android:name="android.intent.action.SEND" \/>\s*<category android:name="android.intent.category.DEFAULT" \/>\s*<data android:mimeType="text\/plain" \/>/)
    const main = read('android/app/src/main/java/io/github/lordghostsnow/radar/MainActivity.java')
    expect(main).toContain('Intent.ACTION_SEND')
    expect(main).toContain('ShareIntent.buildUrl')
  })

  it('opens shares on the same ?title=&text=#share address the web app reads', () => {
    const java = read('android/app/src/main/java/io/github/lordghostsnow/radar/ShareIntent.java')
    expect(java).toContain('"title="')
    expect(java).toContain('"text="')
    expect(java).toContain('"#share"')
  })

  it('asks for internet access only', () => {
    const perms = [...manifest.matchAll(/<uses-permission android:name="([^"]+)"/g)].map((m) => m[1])
    expect(perms).toEqual(['android.permission.INTERNET'])
  })

  it('keeps signing keys out of the repository', () => {
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        ['node_modules', '.git', 'build', '.gradle'].includes(e.name) ? [] : e.isDirectory() ? walk(resolve(d, e.name)) : [e.name],
      )
    expect(walk(resolve(root, 'android')).filter((f) => /\.(jks|keystore|p12)$/i.test(f))).toEqual([])
    expect(existsSync(resolve(root, 'android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png'))).toBe(true)
  })
})
