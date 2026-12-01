import { useEffect, useRef, useState } from 'preact/hooks'
import { t } from '../lib/i18n'
import { back, navigate } from '../lib/ui'
import { snackbar } from '../components'
import { attachPhoto, fetchPending, type PhotoResult } from '../lib/capture'
import { findQr, fiscalOf, findFiscalOnPhoto, toJpeg, type Found } from '../lib/qr'
import { readPhotos } from '../lib/photoReading'
import { scalar } from '../lib/db'

/** A receipt still without a QR after the photos: read its text now. */
function readIfNoQr(id: number) {
  if (scalar('SELECT status FROM receipts WHERE id = ?', [id]) === 'NO_QR') void readPhotos(id)
}

/** What to tell after a scan (Android: the same short messages on the main screen). */
function told(r: PhotoResult, photos: number) {
  if (r.outcome === 'DUPLICATE') snackbar(t('scan_duplicate'))
  else if (r.outcome === 'NEW_WITH_QR' || r.outcome === 'QR_ADDED') snackbar(navigator.onLine ? t('scan_saved') : t('scan_saved_offline'))
  else if (photos > 0) snackbar(t('scan_saved_no_qr'))
}

/**
 * Pictures from the photo library: each copied into the app (as a JPEG without the original's metadata).
 * Several pictures make one receipt until one shows a different receipt's QR (as on Android).
 */
export async function importImages(files: FileList | File[]): Promise<void> {
  let session: number | null = null
  let sessionQr: string | null = null
  let last: PhotoResult | null = null
  let n = 0
  for (const f of Array.from(files)) {
    let img: ImageBitmap
    try { img = await createImageBitmap(f) } catch { continue }
    const qr = await findFiscalOnPhoto(img)
    if (qr && sessionQr && qr !== sessionQr) session = null
    const jpeg = await toJpeg(img)
    img.close()
    last = await attachPhoto(session, jpeg, Date.now(), qr, 'GALLERY')
    session = last.receiptId
    if (qr) sessionQr = qr
    n++
  }
  if (last) { told(last, n); readIfNoQr(last.receiptId) }
  void fetchPending()
}

/** The camera: finds the receipt's QR, takes the picture by itself and goes back. The shutter: receipts without QR. */
export function Camera() {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [codes, setCodes] = useState<Found[]>([])
  const [size, setSize] = useState({ w: 1, h: 1 })
  const [photos, setPhotos] = useState(0)
  const [busy, setBusy] = useState(false)
  const session = useRef<number | null>(null)
  const last = useRef<PhotoResult | null>(null)
  const done = useRef(false)
  const count = useRef(0)
  const gallery = useRef<HTMLInputElement>(null)

  const finish = () => {
    if (done.current) return
    done.current = true
    if (last.current) { told(last.current, count.current); readIfNoQr(last.current.receiptId) }
    void fetchPending()
    navigate('/')
  }

  const frame = (): HTMLCanvasElement | null => {
    const v = video.current
    if (!v || !v.videoWidth) return null
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    return c
  }

  const take = async (qr: string | null) => {
    const c = frame()
    if (!c) return null
    setBusy(true)
    try {
      // The shutter: look once more for a QR on the still picture (also in its parts).
      const url = qr ?? await findFiscalOnPhoto(await createImageBitmap(c))
      const r = await attachPhoto(session.current, await toJpeg(c), Date.now(), url)
      session.current = r.receiptId
      last.current = r
      count.current++
      setPhotos(count.current)
      return r
    } finally { setBusy(false) }
  }

  useEffect(() => {
    let stream: MediaStream | null = null
    let stop = false
    let seen: string | null = null
    let seenCount = 0
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setError(t('camera_unavailable')); return }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
      } catch (e) {
        setError((e as Error).name === 'NotAllowedError' ? t('camera_denied') : t('camera_unavailable'))
        return
      }
      if (stop) { stream.getTracks().forEach((tr) => tr.stop()); return }
      const v = video.current!
      v.srcObject = stream
      await v.play().catch(() => {})
      // Looks for the QR several times a second; a fiscal QR in two frames in a row: the picture is taken.
      while (!stop) {
        if (v.videoWidth && !done.current) {
          const found = await findQr(v)
          if (stop) break
          setSize({ w: v.videoWidth, h: v.videoHeight })
          setCodes(found)
          const url = fiscalOf(found)
          if (url && url === seen) seenCount++
          else { seen = url; seenCount = url ? 1 : 0 }
          if (url && seenCount >= 2 && session.current == null) {
            const r = await take(url)
            if (r) { finish(); break }
          }
        }
        await new Promise((r) => setTimeout(r, 120))
      }
    }
    void start()
    return () => { stop = true; stream?.getTracks().forEach((tr) => tr.stop()) }
  }, [])

  const fiscal = (f: Found) => fiscalOf([f]) != null
  return (
    <div class="camera">
      <video ref={video} playsInline muted autoPlay />
      <svg class="qr-layer" viewBox={`0 0 ${size.w} ${size.h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {codes.map((c) => (
          <polygon points={c.corners.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke-width={Math.max(4, size.w / 200)}
            stroke={fiscal(c) ? '#4ADE80' : '#FACC15'} stroke-linejoin="round" />
        ))}
      </svg>
      <div class="camera-top">
        <button class="cam-btn" aria-label={t('close')} onClick={() => (photos > 0 ? finish() : back())}>✕</button>
        <span class="cam-hint">{error ?? (photos > 0 ? t('camera_photos', photos) : t('camera_hint'))}</span>
      </div>
      <div class="camera-bottom">
        <button class="cam-btn" aria-label={t('from_gallery')} onClick={() => gallery.current?.click()}>🖼</button>
        <button class="shutter" aria-label={t('take_photo')} disabled={busy || error != null} onClick={() => void take(null)} />
        <button class="cam-btn" aria-label={t('done')} disabled={photos === 0} onClick={finish}>✓</button>
      </div>
      <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={async (e) => {
        const files = (e.target as HTMLInputElement).files
        if (!files?.length) return
        done.current = true
        setBusy(true)
        await importImages(files)
        navigate('/')
      }} />
    </div>
  )
}
