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

Almost everything the Android app does, with the same data:

- **Scanning receipts:** the camera finds the receipt's QR code and takes the picture by itself; the
  receipt is downloaded from the tax office (products, VAT, shop, company, payment); offline it waits
  and downloads when you're back online. Pictures from the photo library too. The same receipt scanned
  twice stays one expense; scanning one from the trash brings it back.
- **Receipts without a working QR code:** the text is read on the device (Tesseract, the same parser as on
  Android); if that reading is poor and you set up AI with your own key, the AI reads the photo. A second
  photo of the same receipt joins the first.
- **Automatic categories:** the kind of shop, the built-in dictionary (the Android one), the shared
  catalog, Open Food Facts by barcode, and optionally AI with your own key; your rules always win
- **Bottom bar as on Android:** Expenses · Accounts · Scan · Stats · Inbox
- **Accounts** with balances, corrections and currencies; **currencies and exchange rates** (totals in
  your main currency, converted at each purchase's day rate)
- **Statistics:** week / month / year / dates, comparison and pace, spending over time, categories
  (with subcategories), what you buy and price changes, shops, accounts, cash or card, days of the week,
  the when-you-spend heat map, recurring per month, VAT, biggest purchases
- **Recurring expenses:** added when the app is opened (missed dates are caught up once); "Make recurring" on a receipt
- **Inbox:** products without a category (one tap makes a rule), receipts that need a look, news
- Manual expenses with "✨ Auto"; receipt details (products, categories, account, company, photos, add photo)
- Settings as on Android; feedback by email (typed or dictated, with screenshots); first-launch tips
- Trash, privacy mode, English / Russian / Serbian (Cyrillic and Latin), dark and light theme, display size
- Export and restore in the Android format; photo cleanup by age (optional)
- Works offline (service worker)

**Not possible on iPhone, in any app:** catching card payments from wallet notifications and Booking
emails (iOS doesn't let apps read other apps' notifications), and reminders at a set time. Recurring
expenses are added when you open the app.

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
