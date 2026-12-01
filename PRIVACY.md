# Privacy

GdePare for the web keeps everything on your device, in this browser's storage (IndexedDB): the
database and the receipt photos. There is no account. The only server of ours is a tiny relay to the
tax office (below), which stores nothing.

| What | Where it goes | When |
|---|---|---|
| The app's files | Downloaded from GitHub Pages (`fortunato28.github.io`) | When you open the app or it updates. GitHub sees your IP address, as for any web page. |
| Export file | Wherever you save or share it | Only when you make an export. It is not encrypted: keep it safe. |
| A scanned receipt's QR link | Through the GdePare relay (`gdepare-relay.gdepare.workers.dev`, a Cloudflare Worker, code in [`relay/`](relay/)) to the Serbian tax office (`suf.purs.gov.rs`), which sends the receipt back | After you scan a receipt with a QR code. The link is the same one printed on the receipt. The relay fetches only tax-office receipt links, keeps and logs nothing; Cloudflare and the tax office see the request, like any web request. Photos never leave the device. |
| Feedback letter | Your own email app, to `gdepare.feedback@gmail.com`; with pictures, through the share menu | Only when you tap Send. The letter has your text, the pictures you added (copies without location or other metadata), the app version, device type and browser, and the language. Nothing about your expenses. |
| Dictation (feedback) | The browser's speech recognition: on iPhone Apple's, in Chrome Google's | Only while 🎤 Speak is on. |

Nothing else leaves your device in this version. New features that use the network (exchange rates,
the shared product catalog, AI) will be listed here,
the same way as in the [Android app's privacy notes](https://github.com/Fortunato28/gdepare/blob/main/PRIVACY.md),
before they ship.

**Your data can be lost** if the browser clears it: on iPhone this can happen when you remove the
app from the home screen, or when Safari's storage is cleared. Make an export now and then
(Settings → Export & restore). The app asks the browser to keep its data ("persistent storage").
