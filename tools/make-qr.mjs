// Makes the test picture tests/fixtures/receipt-qr.png (a fiscal receipt QR code; tests/fixtures/receipt-photo.jpg puts it on a drawn receipt).
// Run: node tools/make-qr.mjs
import { prepareZXingModule, writeBarcode } from 'zxing-wasm/writer'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const wasm = fileURLToPath(new URL('../node_modules/zxing-wasm/dist/writer/zxing_writer.wasm', import.meta.url))
prepareZXingModule({ overrides: { wasmBinary: readFileSync(wasm).buffer } })
const url = 'https://suf.purs.gov.rs/v/?vl=A0RFTU8wMDAxREVNTzAwMDF0dGVzdA%3D%3D'
const out = await writeBarcode(url, { format: 'QRCode', scale: 6, withQuietZones: true })
if (out.error) throw new Error(out.error)
writeFileSync(fileURLToPath(new URL('../tests/fixtures/receipt-qr.png', import.meta.url)), Buffer.from(await out.image.arrayBuffer()))
console.log('QR for', url)
