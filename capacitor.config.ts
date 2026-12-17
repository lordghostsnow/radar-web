import type { CapacitorConfig } from '@capacitor/cli'

// Android app wrapper. The built web app (dist/) is bundled inside the APK,
// so Radar opens offline and without a browser bar.
const config: CapacitorConfig = {
  appId: 'io.github.lordghostsnow.radar',
  appName: 'Radar',
  webDir: 'dist',
  backgroundColor: '#0D1117',
  android: {
    // Plain http:// requests are not needed: everything Radar calls is https.
    allowMixedContent: false,
  },
}

export default config
