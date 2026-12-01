// Finding QR codes: the browser's own BarcodeDetector where it exists (Chrome on Android), otherwise ZXing
// compiled to WebAssembly (Safari has no BarcodeDetector). The WebAssembly file is served by this app,
// never from a CDN, so scanning works offline.
import { BarcodeDetector as ZXingDetector, prepareZXingModule } from 'barcode-detector/ponyfill'
import zxingWasm from 'zxing-wasm/reader/zxing_reader.wasm?url'
import { fiscalUrl } from './fiscal'

prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? zxingWasm : prefix + path) } })

export interface Found { value: string; corners: { x: number; y: number }[] }

interface Detector { detect(src: ImageBitmapSource): Promise<{ rawValue: string; cornerPoints: readonly { x: number; y: number }[] }[]> }
let detector: Promise<Detector> | null = null

async function makeDetector(): Promise<Detector> {
  const Native = (globalThis as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector
  try {
    if (Native && (await Native.getSupportedFormats()).includes('qr_code')) return new Native({ formats: ['qr_code'] })
  } catch { /* fall back */ }
  return new ZXingDetector({ formats: ['qr_code'] }) as unknown as Detector
}

export async function findQr(src: ImageBitmapSource): Promise<Found[]> {
  detector ??= makeDetector()
  try {
    return (await (await detector).detect(src)).map((b) => ({ value: b.rawValue, corners: [...b.cornerPoints] }))
  } catch {
    return []
  }
}

/** The fiscal receipt link among the codes, if any. */
export function fiscalOf(found: Found[]): string | null {
  for (const f of found) { const u = fiscalUrl(f.value); if (u) return u }
  return null
}

/**
 * A saved photo: the whole picture, then overlapping parts of it enlarged (a small QR on a big photo is
 * found more often that way, as on Android).
 */
export async function findFiscalOnPhoto(img: ImageBitmap): Promise<string | null> {
  const whole = fiscalOf(await findQr(img))
  if (whole) return whole
  const { width: w, height: h } = img
  const tiles: [number, number, number, number][] = []
  for (const [fx, fy] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5], [0.25, 0.25]]) tiles.push([fx * w, fy * h, w / 2, h / 2])
  for (const [fy] of [[0], [1 / 3], [2 / 3]]) tiles.push([0, fy * h, w, h / 3])
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  for (const [x, y, tw, th] of tiles) {
    const scale = Math.min(2, 1600 / Math.max(tw, th))
    canvas.width = Math.round(tw * scale)
    canvas.height = Math.round(th * scale)
    ctx.drawImage(img, x, y, tw, th, 0, 0, canvas.width, canvas.height)
    const u = fiscalOf(await findQr(ctx.getImageData(0, 0, canvas.width, canvas.height)))
    if (u) return u
  }
  return null
}

/** JPEG of a picture, at most [maxSide] px (Android: PhotoStore.MAX_SIDE), without the original's metadata. */
export async function toJpeg(src: CanvasImageSource & { width: number; height: number }, maxSide = 4096, quality = 0.9): Promise<Uint8Array> {
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(src.width * scale)
  canvas.height = Math.round(src.height * scale)
  canvas.getContext('2d')!.drawImage(src, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('JPEG failed'))), 'image/jpeg', quality))
  return new Uint8Array(await blob.arrayBuffer())
}

/** Loads the QR reader's WebAssembly once in the background, so scanning also works offline later. */
export function warmUp() {
  setTimeout(() => { void fetch(zxingWasm).catch(() => {}) }, 3000)
}
