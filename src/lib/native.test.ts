import { describe, expect, it } from 'vitest'
import { isNativeApp } from './native'

const fake = (Capacitor?: unknown) => ({ Capacitor }) as unknown as Window

describe('isNativeApp', () => {
  it('is false in a browser', () => {
    expect(isNativeApp(fake())).toBe(false)
    expect(isNativeApp()).toBe(false)
  })
  it('is true inside the Android app', () => {
    expect(isNativeApp(fake({ isNativePlatform: () => true }))).toBe(true)
  })
  it('is false when Capacitor runs on the web', () => {
    expect(isNativeApp(fake({ isNativePlatform: () => false }))).toBe(false)
  })
})
