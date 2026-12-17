# Radar web app

Radar is the web and phone side of your LinkedIn job-hunt system. It reads the posts the browser extension saves to your Google Sheet, lets you sort them (Inbox, Pipeline, post detail), edit keywords and score weights, and shows whether the extension is running or paused on a captcha.

It is an installable web app (PWA) and an Android app. Install the APK (section 4) or the web app from Chrome, and Radar appears in the share menu, so a LinkedIn post shared from the LinkedIn app lands in Radar.

**Android APK:** https://github.com/lordghostsnow/radar-web/releases/latest/download/radar.apk

**Live app:** https://lordghostsnow.github.io/radar-web/ (published from this repository by GitHub Pages).

It works in two modes:

- **Sample data** (default): runs entirely in the browser with made-up posts (company names are sectors only). Nothing leaves the device.
- **My Google Sheet**: reads and writes your Sheet through a small Apps Script web app that you deploy in your own Google account.

---

## 1. Run it on your computer

You need Node.js 20 or newer.

```
npm install
npm run dev
```

Open the address it prints (usually http://localhost:5173).

| Command | What it does |
|---|---|
| `npm run dev` | Development server with live reload |
| `npm run build` | Type check and production build into `dist/` |
| `npm run preview` | Serve the production build locally (service worker active) |
| `npm test` | Build, then run all 120 tests |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | Oxlint |

---

## 2. Connect your Google Sheet

All of this happens in your own Google account. Nothing here creates accounts or shares data with anyone else.

1. Create a new Google Sheet, for example "Radar".
2. In the Sheet: **Extensions > Apps Script**.
3. Replace the content of `Code.gs` with `apps-script/Code.gs` from this project.
4. Click the gear (**Project Settings**), tick **Show "appsscript.json" manifest file in editor**, then replace `appsscript.json` with `apps-script/appsscript.json`.
5. In the editor, pick the function `setup` and click **Run**. Google asks you to authorize the script the first time. `setup` creates the tabs (`posts`, `config`, `logs`) and generates a 64-character token. Running it again is safe: it only adds missing columns.
6. Open **Executions** (or the log panel) and copy the token printed by `setup`. Keep it private.
7. **Deploy > New deployment > Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Copy the URL ending in `/exec`.
8. In Radar, open **Settings > Connection**, choose **My Google Sheet**, paste the `/exec` URL and the token, then press **Test and save**. Radar checks the connection before saving anything.

"Anyone" is needed so the app and the extension can reach the script without a Google sign-in. Every call still needs the token, which is compared in constant time.

**Updating the script later:** edit `Code.gs`, then **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**. This keeps the same `/exec` URL. Creating a brand new deployment gives a new URL that you would have to paste again.

**Changing the token:** run `rotateToken` in the editor, copy the new token from the log, and paste it into Radar Settings and the extension.

### Optional: instant captcha alerts by Telegram and email

When the extension hits a captcha or a warning page, it pauses, shows a Chrome notification, and calls the script's `alert` action. The script then sends:

- an **email** to `ALERT_EMAIL`, or to your own Google address if that property is empty;
- a **Telegram** message if both `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are set.

Set these in Apps Script under **Project Settings > Script properties**. To get the Telegram values, create a bot with @BotFather and send it one message, then read your chat id from `https://api.telegram.org/bot<token>/getUpdates`. Radar shows the extension as **Paused** until a `resume` is logged.

---

## 3. Put it online (free): GitHub Pages

This repository publishes itself. Every push to `main` runs `.github/workflows/pages.yml`, which installs, type checks, builds, runs the tests and deploys `dist/` to:

**https://lordghostsnow.github.io/radar-web/**

- The build uses relative paths (`base: './'` in `vite.config.ts`), so the app, the manifest, the service worker and the share target all work under the `/radar-web/` sub-path.
- To redeploy without a code change: **Actions > Deploy to GitHub Pages > Run workflow**.
- One-time setup on GitHub: **Settings > General > Change visibility > Public** (free Pages needs a public repository), then **Settings > Pages > Source: GitHub Actions**, then **Actions > Deploy to GitHub Pages > Run workflow**.

The repository is public, which free GitHub Pages needs. That is safe because the code holds no token, Sheet link or personal detail: the Apps Script URL, the token and your first name live only in each browser's local storage, set from Radar's Settings.

Other free hosts work too: Cloudflare Pages or Netlify (build `npm run build`, output `dist`, Node 20 or newer).

---

## 4. Install on your Android phone

### Option A: the Radar app (APK)

1. On the phone, open **https://github.com/lordghostsnow/radar-web/releases/latest/download/radar.apk** in Chrome. The file `radar.apk` downloads (a few MB).
2. Open the downloaded file (Chrome's download bar, or the **Files** app > Downloads).
3. Android asks whether to allow installs from Chrome: tap **Settings**, turn on **Allow from this source**, go back, then tap **Install**. Play Protect may warn that it doesn't know the developer: tap **More details > Install anyway**.
4. Open **Radar** from the app drawer. It works offline, with no browser bar, and **Share > Radar** from the LinkedIn app opens the Add a post screen.

Every push to `main` builds a new APK (**Actions > Build Android APK**) and publishes it on the **Releases** page. To update, download and open the new `radar.apk`; it installs over the old one and keeps your settings.

The APK is signed with a debug key kept in the Actions cache. If that cache expires (after 7 days without a build), the next APK has a new key and Android refuses to install it over the old one: uninstall Radar first, then re-enter your settings. For a permanent key, create one with `keytool` on your computer and add it as repository secrets `RADAR_KEYSTORE_BASE64` (the .jks file in base64), `RADAR_KEYSTORE_PASSWORD`, `RADAR_KEY_ALIAS` and `RADAR_KEY_PASSWORD`; the workflow then builds a signed release APK. Never commit the key.

The Android project lives in `android/` (Capacitor). To rebuild it yourself: `npm run build && npx cap sync android`, then `cd android && ./gradlew assembleDebug` (needs Node 24+, Java 21 and the Android SDK).

### Option B: install the web app from Chrome

1. On the phone, open **https://lordghostsnow.github.io/radar-web/** in **Chrome**.
2. Tap Chrome's menu (three dots), then **Install app** (some phones say **Add to Home screen**). You can also go to Radar's **Settings > Phone app** and press **Install**.
3. Open Radar from the home screen. It runs full screen and opens on sample data.

### First steps (both options)

- In **Settings**, type your first name if you want the greeting and email sign-off to use it.
- To use your real posts, connect your Google Sheet in **Settings > Connection** (section 2 above). That part is yours to do once, in your own Google account: create the Sheet, paste `Code.gs`, run `setup`, deploy the web app, then paste its `/exec` URL and token into Radar on each device.

### Share from LinkedIn

In the LinkedIn app, on a post: **Share > Radar**. Radar opens on the Share screen, shows the cleaned link (tracking parameters removed), tells you if the post is already saved, and adds it to your Inbox with an optional note. Radar must be installed (APK or web app) to show up in the share menu.

---

## 5. Using the app

- **Today**: the morning five (new posts above your score threshold from the last 24 hours) and follow-ups due.
- **Inbox**: filters (score 80+, with email, French, English, shared from phone), search, sort by best match or newest. On desktop, keyboard: `J`/`K` move, `G` keep, `A` archive, `O` open on LinkedIn.
- **Pipeline**: drag cards between columns, or use the "Move to" menu on phone. Cards applied 7+ days ago get a Follow up badge. Archived posts can be restored.
- **Post detail**: contact email with a ready French application email, CV check, score breakdown, notes.
- **Settings**: connection, extension status, keywords and score weights, your first name, light (Morning Paper) or dark (Signal) look, phone install.

In sample mode, Settings > Extension has tools to simulate a captcha pause, resume, load 1,500 posts, and reset the sample data.

---

## 6. API contract (Apps Script)

Every call is `POST <exec url>` with a `text/plain` body (JSON), so the token never appears in a URL and no CORS preflight is needed:

```
{ "action": "listPosts", "token": "...", ... }
```

Answer: `{ "ok": true, "data": ... }` or `{ "ok": false, "error": "unauthorized" | "bad_json" | "unknown_action" | ... }`.

| Action | Body | Notes |
|---|---|---|
| `listPosts` | `status`: `open` (default), `all`, or one status | Skips duplicate rows |
| `upsertPosts` | `posts`: up to 200 | Dedupe on `post_id`. Existing rows only get empty fields filled, `seen_count` +1, `last_seen_at`. Status and notes are never overwritten |
| `updateStatus` | `post_id`, `status`, `notes?` | `bad_status`, `not_found` |
| `addShared` | `post_id`, `url`, `note?` | https linkedin.com or lnkd.in only (`not_linkedin`) |
| `getConfig` / `setConfig` | `config` | Only whitelisted keys |
| `getStatus` | | `running`, `idle`, or `paused` with the open alert |
| `log` | `entry` with `type` | `session_start`, `session_end`, `resume` (closes open alerts), `error` |
| `alert` | `entry` with `type` (`alert` or `alert_test`) and `alert_kind` | Pauses, sends Telegram and email. `alert_test` never pauses. Kinds: captcha, checkpoint, unusual_activity, logged_out, selectors |

A plain GET on the `/exec` URL returns `{ok:true, data:{name:"Radar API", version:1}}`, which is handy to check the deployment.

---

## 7. Security notes

- The token is stored only in the browser's local storage and in the Apps Script properties. It is never in the code, the build, or a URL (a test checks the build for this).
- Writes use a script lock, so the extension and the phone cannot overwrite each other.
- Any cell value starting with `=`, `+`, `-`, `@`, tab or carriage return is prefixed with `'`, so post text cannot run as a Sheets formula. Long text is capped at 5,000 characters.
- Radar only reads data and changes statuses. The extension is read-only on LinkedIn and pauses on any captcha or warning; nothing here tries to get around LinkedIn's checks.

---

## 8. Tests

`npm test` runs 128 tests in 10 files:

- LinkedIn link parsing and cleaning, Sheet row mapping, config, time helpers
- Sheet data source: requests, errors (timeout, network, HTML answer, unauthorized), offline cache
- Sample data source: statuses, dedupe, shared posts, alerts, large data
- Apps Script `Code.gs` run in a simulated Google environment (27 tests: setup, token, lock, upsert rules, formula escaping, alerts, status)
- Contract tests: the app's real Sheet client talking to the real `Code.gs`
- 35 interface tests at phone (390 px) and desktop (1280 px) widths: navigation, keyboard shortcuts, theme switch, first-name setting, captcha banner, empty, error, cached and unauthorized states, 1,500 posts, share flows, pipeline moves and undo, settings validation
- Build checks: manifest, share target, icon sizes, service worker precache and offline fallback, no secrets in the build
- Android app checks: bundled build, share-menu entry, internet permission only, no signing key in the repository (plus 3 JUnit tests for the share address, run by the APK workflow)

### Not tested here

- Installing the APK or the web app on a real Android phone and sharing from the LinkedIn app.
- The service worker and offline mode running in a real browser (the build output is checked, but no real browser was available).
- A live Apps Script deployment in a Google account, and real Telegram and email delivery.
