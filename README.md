# GdePare for the web (iPhone, Android, computers)

<img src="public/icons/icon.svg" width="96" align="right" alt="">

The web version of [GdePare](https://github.com/Fortunato28/gdepare), an expense tracker built around
Serbian fiscal receipts. It is made for iPhone, where installing an app outside the App Store isn't
possible for free: open the page in Safari, tap **Share → Add to Home Screen**, and it works like an
app, offline, with its own icon. It works the same on Android and on computers.

**Open it:** https://fortunato28.github.io/gdepare_web/

Your data stays on your device, in the browser's storage. See [PRIVACY.md](PRIVACY.md).

## Same data as the Android app

The database is the Android app's own SQLite schema (Room schema 16). A fresh install starts from
`public/template.db`, which the Android app's code generates (same tables, starter categories and
Room identity). So **an export from one app restores in the other**: Settings → Export & restore.
Both directions are tested (see below).

## What works

- **Scanning receipts:** the camera finds the receipt's QR code and takes the picture by itself; the
  receipt is downloaded from the tax office (products, VAT, shop, company, payment); offline it waits
  and downloads when you're back online. No QR: take photos with the shutter. Pictures from the photo
  library too. The same receipt scanned twice stays one expense; scanning one from the trash brings it back.
- Expenses for the month by day, earlier months, totals by currency
- Settings as on Android: start screen (Expenses or Camera), which buttons Expenses shows, language,
  theme, display size, categories, rules, storage, export & restore; trash in the ⋮ menu
- Feedback: type or dictate, add up to 5 screenshots, sent by your own email app
- Manual expenses: name, amount, currency, date and time, account, category grid (most used first,
  subcategories), "✨ Auto" (your rule for that name)
- Receipt details: products, categories (changing one makes a rule, as on Android), company, photos
- Categories: add, rename, icon, colour, subcategories
- Trash (nothing is deleted for good), privacy mode (amounts blurred), English / Russian / Serbian
  (Cyrillic and Latin), dark and light theme
- Export and restore in the Android format; the replaced data is kept aside and can be brought back
- Works offline (service worker)

## Coming next

Statistics, exchange rates, accounts,
recurring expenses, automatic categories (dictionary, shared catalog, AI with your own key), reading
receipts from photos.

**Not possible on iPhone, in any app:** catching card payments from wallet notifications (iOS doesn't
let apps read other apps' notifications) and notifications at a set time.

## Tax-office relay

The tax office's site doesn't let web pages read it (no CORS), so receipts are fetched through a tiny
Cloudflare Worker in [`relay/`](relay/): it only fetches `suf.purs.gov.rs/v/?vl=...` links and stores
nothing. To use your own, deploy it (`npx wrangler deploy` in `relay/`) and build with
`VITE_RELAY_URL=https://your-relay.example`.

## Build and test

```sh
npm ci
npm run dev          # http://localhost:5173
npm test             # unit tests
npm run build
npx playwright install chromium
npx playwright test  # in a browser with an iPhone-sized screen; BROWSERS=webkit for Safari's engine
```

CI runs the browser tests in Chromium and WebKit on Linux, then publishes `dist/` to
GitHub Pages.

Regenerate the starting database after an Android schema change (in the Android repository):

```sh
GDEPARE_WEB_TEMPLATE=../GdePare_IOS/src/data-out ./gradlew testDebugUnitTest --tests '*WebTemplateExport*'
# then: template.db -> public/, starter-names.json -> src/data/
```

`tests/fixtures/android-export.zip` is an export made by the Android app's code (made-up data).

## License

MIT, see [LICENSE](LICENSE).
