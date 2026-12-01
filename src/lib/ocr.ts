// Text recognition of receipt photos on the device (Android: OcrEngine with Tesseract). Tesseract compiled to
// WebAssembly; the recognition models (Serbian Cyrillic and Latin, English, ~15 MB) are downloaded once from
// jsDelivr and kept by the browser. The photo never leaves the device.
import { createWorker, PSM, type Worker } from 'tesseract.js'

export const LANGUAGES = 'srp+srp_latn+eng'
export const ENGINE = 'tesseract.js'

let worker: Promise<Worker> | null = null

function base(): string {
  return new URL('./tesseract/', document.baseURI).href
}

/** Fails instead of waiting forever (the worker doesn't report a failed model download by itself). */
function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(what + ' took too long')), ms)
    p.then((v) => { clearTimeout(t); resolve(v) }, (e) => { clearTimeout(t); reject(e) })
  })
}

async function getWorker(): Promise<Worker> {
  if (!worker) {
    let fail: (e: unknown) => void = () => {}
    const failed = new Promise<never>((_, reject) => { fail = reject })
    const created = createWorker(LANGUAGES, 1, {
      workerPath: base() + 'worker.min.js',
      corePath: base(),
      workerBlobURL: false,
      errorHandler: (e: unknown) => fail(e),
    }).then(async (w) => { await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: '1' }); return w })
    worker = withTimeout(Promise.race([created, failed]), 180_000, 'Loading the recognition models')
    worker.catch(() => {
      worker = null
      void created.then((w) => w.terminate()).catch(() => {})
    })
  }
  return worker
}

/** A grey, contrast-stretched copy at most 2400 px wide: Tesseract reads thermal receipts better that way. */
async function prepare(jpeg: Uint8Array): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(new Blob([jpeg as BlobPart], { type: 'image/jpeg' }))
  const scale = Math.min(1, 2400 / img.width)
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, c.width, c.height)
  img.close()
  const data = ctx.getImageData(0, 0, c.width, c.height)
  const px = data.data
  let lo = 255, hi = 0
  const grey = new Uint8ClampedArray(px.length / 4)
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const g = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000
    grey[j] = g
    if (g < lo) lo = g
    if (g > hi) hi = g
  }
  const range = Math.max(1, hi - lo)
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const v = ((grey[j] - lo) * 255) / range
    px[i] = px[i + 1] = px[i + 2] = v
  }
  ctx.putImageData(data, 0, 0)
  return c
}

/** Text of each photo. Throws if the models can't be downloaded (offline the first time). */
export async function recognize(photos: Uint8Array[]): Promise<string[]> {
  const w = await getWorker()
  const out: string[] = []
  for (const p of photos) {
    const { data } = await withTimeout(w.recognize(await prepare(p)), 120_000, 'Reading the text')
    if (data.text.trim()) out.push(data.text)
  }
  return out
}
