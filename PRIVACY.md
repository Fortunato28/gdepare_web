# Privacy

GdePare for the web keeps everything on your device, in this browser's storage (IndexedDB): the
database and the receipt photos. There is no account. The only server of ours is a tiny relay to the
tax office (below), which stores nothing.

| What | Where it goes | When |
|---|---|---|
| The app's files | Downloaded from GitHub Pages (`fortunato28.github.io`) | When you open the app or it updates. GitHub sees your IP address, as for any web page. |
| Export file | Wherever you save or share it | Only when you make an export. It is not encrypted: keep it safe. |
| A scanned receipt's QR link | Through the GdePare relay (`gdepare-relay.gdepare.workers.dev`, a Cloudflare Worker, code in [`relay/`](relay/)) to the Serbian tax office (`suf.purs.gov.rs`), which sends the receipt back | After you scan a receipt with a QR code. The link is the same one printed on the receipt. The relay fetches only tax-office receipt links, keeps and logs nothing; Cloudflare and the tax office see the request, like any web request. Photos never leave the device. |
| Exchange rates | Downloaded from the free currency-api (via jsDelivr, or its pages.dev mirror) | Once a day and for past purchases in another currency. Only the file is downloaded; nothing about you is sent. |
| Shared product catalog | Downloaded whole from the GdePare catalog on GitHub (via jsDelivr or raw.githubusercontent.com) | At most once a day, so no request says which product you bought. |
| My corrections (on by default) | The GdePare catalog collector (`gdepare-catalog.gdepare.workers.dev`, a Cloudflare Worker) | When you set a category for a product from a tax-office receipt (or the AI chose one): its name, barcode and category, with a random install ID (kept only hashed) — never names you typed yourself. The collector counts agreement by network, using a keyed hash of your IP address; the address itself is not stored. Switch off in AI product recognition → Share my corrections. |
| A product's barcode | Open Food Facts (`world.openfoodfacts.org`) | For a product the dictionary and the catalog don't know, if the receipt has its barcode. Only the barcode. |
| News from the developer | Downloaded from the catalog repository on GitHub | At most twice a day. Only the file is downloaded. |
| Text recognition models | Downloaded once from jsDelivr (Tesseract, ~15 MB) | The first time a receipt without a QR code is read. The photo itself is read on your device and never sent for this. |
| Product names; receipt photos (only if switched on) | The AI provider you chose, with your own key (Anthropic, OpenAI, Google, …) | Only if you set up AI (off by default). Product names (and the kind of shop, like “pharmacy”) to sort them; the names of shops the dictionary doesn't know only if “Send shop names too” is on; photos of receipts without a working QR code only if “Read receipts without a working QR code” is on. Never amounts or dates as such, and no data goes to GdePare. The key is kept only in this browser. |
| Feedback letter | Your own email app, to `gdepare.feedback@gmail.com`; with pictures, through the share menu | Only when you tap Send. The letter has your text, the pictures you added (copies without location or other metadata), the app version, device type and browser, and the language. Nothing about your expenses. |
| Dictation (feedback) | The browser's speech recognition: on iPhone Apple's, in Chrome Google's | Only while 🎤 Speak is on. |

Nothing else leaves your device. New features that use the network will be listed here,
the same way as in the [Android app's privacy notes](https://github.com/Fortunato28/gdepare/blob/main/PRIVACY.md),
before they ship.

**Your data can be lost** if the browser clears it: on iPhone this can happen when you remove the
app from the home screen, or when Safari's storage is cleared. Make an export now and then
(Settings → Export & restore). The app asks the browser to keep its data ("persistent storage").
