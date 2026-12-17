/**
 * True inside the Android APK (Capacitor). The app files ship inside the APK,
 * so there is no service worker or browser install prompt there.
 */
export function isNativeApp(w: Window = window): boolean {
  const cap = (w as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  return typeof cap?.isNativePlatform === 'function' && cap.isNativePlatform() === true
}
