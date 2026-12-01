# GdePare relay

A tiny Cloudflare Worker for the web app. Browsers can't read the Serbian tax office's receipt pages
directly (no CORS headers), so the app asks this relay: `GET /receipt?url=<receipt QR link>`.

- Only `https://suf.purs.gov.rs/v/?vl=...` links are fetched; anything else is refused.
- Nothing is stored or logged; the answer (at most 1 MB) goes straight back.

Deploy your own: `npx wrangler deploy` in this folder, then set `VITE_RELAY_URL` when building the app.
