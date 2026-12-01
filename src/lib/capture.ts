// Receipt photos and tax-office downloads (Android: CaptureDao.attachPhoto, ReceiptFetcher, FetchDao.applyFetched).
import { all, one, run, write, lastId, scalar } from './db'
import { idb } from './idb'
import { normalizeName } from './serbian'
import { parseReceipt, FiscalParseError, PARSER_VERSION, type ParsedReceipt } from './fiscal'
import { autoCategorize } from './autocat'

/** Our relay to the tax office (browsers can't read it directly). Set VITE_RELAY_URL to use your own. */
export const RELAY = (import.meta.env.VITE_RELAY_URL as string | undefined) ?? 'https://gdepare-relay.gdepare.workers.dev'

export type PhotoOutcome = 'NEW_WITH_QR' | 'NEW_NO_QR' | 'ADDED' | 'QR_ADDED' | 'DUPLICATE'
export interface PhotoResult { receiptId: number; outcome: PhotoOutcome }

/** Photo file name as on Android: receipts/<millis>_<8 random hex>.jpg */
function photoPath(now: number): string {
  const rnd = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')
  return `receipts/${now}_${rnd}.jpg`
}

const nextPosition = (receiptId: number) => Number(scalar('SELECT COALESCE(MAX(position), -1) + 1 FROM receipt_photos WHERE receiptId = ?', [receiptId]))
const defaultAccount = () => scalar('SELECT id FROM accounts WHERE isDefault = 1 AND archived = 0 LIMIT 1')

/**
 * Saves one photo (the file first, then the database) and decides which receipt it belongs to.
 * [sessionReceiptId]: the receipt of the current camera session, null for the first shot.
 * [qrUrl]: the fiscal receipt link found on the photo, if any.
 */
export async function attachPhoto(sessionReceiptId: number | null, jpeg: Uint8Array, takenAt: number, qrUrl: string | null,
  source: 'CAMERA' | 'GALLERY' = 'CAMERA'): Promise<PhotoResult> {
  const path = photoPath(takenAt)
  await idb.put('photos', path, jpeg)
  return write(() => {
    const existingV = qrUrl == null ? null : scalar('SELECT receiptId FROM raw_receipts WHERE qrUrl = ? ORDER BY id LIMIT 1', [qrUrl])
    const existing = existingV == null ? null : Number(existingV)
    // Scanning a receipt that is in the trash brings it back.
    if (existing != null) run('UPDATE receipts SET deletedAt = NULL WHERE id = ?', [existing])
    let result: PhotoResult
    if (sessionReceiptId == null) {
      if (existing != null) result = { receiptId: existing, outcome: 'DUPLICATE' }
      else {
        run('INSERT INTO receipts (source, type, status, currency, createdAt, accountId) VALUES (?, \'SALE\', ?, \'RSD\', ?, ?)',
          [source, qrUrl ? 'PENDING' : 'NO_QR', takenAt, defaultAccount()])
        const id = lastId()
        if (qrUrl) run('INSERT INTO raw_receipts (receiptId, qrUrl, attempts) VALUES (?, ?, 0)', [id, qrUrl])
        result = { receiptId: id, outcome: qrUrl ? 'NEW_WITH_QR' : 'NEW_NO_QR' }
      }
    } else {
      const hasQr = Number(scalar('SELECT COUNT(*) FROM raw_receipts WHERE receiptId = ?', [sessionReceiptId])) > 0
      if (qrUrl == null || hasQr || existing === sessionReceiptId) result = { receiptId: sessionReceiptId, outcome: 'ADDED' }
      else if (existing != null) {
        // The session receipt turns out to be one scanned before: its photos move there.
        for (const p of all<{ id: number }>('SELECT id FROM receipt_photos WHERE receiptId = ? ORDER BY position', [sessionReceiptId]))
          run('UPDATE receipt_photos SET receiptId = ?, position = ? WHERE id = ?', [existing, nextPosition(existing), p.id])
        deleteEmptyReceipt(sessionReceiptId)
        result = { receiptId: existing, outcome: 'DUPLICATE' }
      } else {
        run('INSERT INTO raw_receipts (receiptId, qrUrl, attempts) VALUES (?, ?, 0)', [sessionReceiptId, qrUrl])
        run("UPDATE receipts SET status = 'PENDING' WHERE id = ? AND status = 'NO_QR'", [sessionReceiptId])
        result = { receiptId: sessionReceiptId, outcome: 'QR_ADDED' }
      }
    }
    run('INSERT INTO receipt_photos (receiptId, relativePath, takenAt, position) VALUES (?, ?, ?, ?)',
      [result.receiptId, path, takenAt, nextPosition(result.receiptId)])
    return result
  })
}

function deleteEmptyReceipt(id: number) {
  run(`DELETE FROM receipts WHERE id = ? AND source != 'MANUAL'
    AND NOT EXISTS (SELECT 1 FROM receipt_photos WHERE receiptId = ?) AND NOT EXISTS (SELECT 1 FROM items WHERE receiptId = ?)
    AND NOT EXISTS (SELECT 1 FROM raw_receipts WHERE receiptId = ?)`, [id, id, id, id])
}

export type FetchOutcome = 'SUCCESS' | 'RETRY' | 'FAILED'

function recordAttempt(rawId: number, http: number | null, body: string | null, error: string) {
  write(() => run(`UPDATE raw_receipts SET httpStatus = ?, responseBody = COALESCE(?, responseBody), fetchedAt = ?, errorMessage = ?,
    attempts = attempts + 1 WHERE id = ?`, [http, body, Date.now(), error, rawId]))
}
const setStatus = (id: number, status: string) => write(() => run('UPDATE receipts SET status = ? WHERE id = ?', [status, id]))

/** Downloads one receipt. The raw answer is always kept, even when it can't be read, to read it again later. */
export async function fetchReceipt(receiptId: number): Promise<FetchOutcome> {
  const r = one<{ status: string }>('SELECT status FROM receipts WHERE id = ?', [receiptId])
  if (!r) return 'FAILED'
  if (r.status === 'FETCHED') return 'SUCCESS'
  const raw = one<{ id: number; qrUrl: string }>('SELECT id, qrUrl FROM raw_receipts WHERE receiptId = ? ORDER BY id LIMIT 1', [receiptId])
  if (!raw) return 'FAILED'
  let code: number, body: string
  try {
    const res = await fetch(`${RELAY}/receipt?url=${encodeURIComponent(raw.qrUrl)}`)
    code = res.status
    body = await res.text()
  } catch (e) {
    recordAttempt(raw.id, null, null, `Network: ${e instanceof Error ? e.message : String(e)}`)
    return 'RETRY'
  }
  if (code < 200 || code > 299) {
    recordAttempt(raw.id, code, body, `HTTP ${code}`)
    // Server trouble or rate limit: later. Other 4xx: the link itself is bad.
    if (code >= 500 || code === 429 || code === 408) return 'RETRY'
    setStatus(receiptId, 'FAILED')
    return 'FAILED'
  }
  let parsed: ParsedReceipt
  try {
    parsed = parseReceipt(body)
  } catch (e) {
    recordAttempt(raw.id, code, body, `Parse: ${e instanceof FiscalParseError ? e.message : String(e)}`)
    setStatus(receiptId, 'FAILED')
    return 'FAILED'
  }
  if (!parsed.isValid) {
    // The receipt may not have reached the tax office yet.
    recordAttempt(raw.id, code, body, 'Receipt not verified by the tax office yet')
    return 'RETRY'
  }
  write(() => {
    const stored = applyFetched(receiptId, raw.id, code, body, parsed)
    assignAccount(stored)
  })
  void autoCategorize()
  return 'SUCCESS'
}

/** Stores a download; the same receipt scanned twice: photos and raw data join the first one. Returns the receipt holding the data. */
function applyFetched(receiptId: number, rawId: number, code: number, body: string, p: ParsedReceipt): number {
  run(`UPDATE raw_receipts SET httpStatus = ?, responseBody = ?, fetchedAt = ?, parserVersion = ?, errorMessage = NULL,
    attempts = attempts + 1 WHERE id = ?`, [code, body, Date.now(), PARSER_VERSION, rawId])
  const dup = scalar('SELECT id FROM receipts WHERE pfrNumber = ? AND id != ? LIMIT 1', [p.pfrNumber, receiptId])
  if (dup != null) {
    const to = Number(dup)
    run('UPDATE receipts SET deletedAt = NULL WHERE id = ?', [to])
    run('UPDATE receipt_photos SET receiptId = ? WHERE receiptId = ?', [to, receiptId])
    run('UPDATE raw_receipts SET receiptId = ? WHERE receiptId = ?', [to, receiptId])
    deleteEmptyReceipt(receiptId)
    return to
  }
  run('INSERT OR IGNORE INTO merchants (pib, name) VALUES (?, ?)', [p.merchantPib, p.merchantName])
  const merchantId = Number(scalar('SELECT id FROM merchants WHERE pib = ?', [p.merchantPib]))
  if (p.merchantName) run('UPDATE merchants SET name = ? WHERE id = ?', [p.merchantName, merchantId])
  const storeV = scalar(`SELECT id FROM stores WHERE merchantId = ?
    AND ((? IS NOT NULL AND locationCode = ?) OR (? IS NULL AND locationCode IS NULL AND name = ?)) LIMIT 1`,
  [merchantId, p.locationCode, p.locationCode, p.locationCode, p.storeName])
  let storeId: number
  if (storeV != null) {
    storeId = Number(storeV)
    run('UPDATE stores SET name = ?, address = ? WHERE id = ?', [p.storeName, p.address, storeId])
  } else {
    run('INSERT INTO stores (merchantId, name, address, locationCode) VALUES (?, ?, ?, ?)', [merchantId, p.storeName, p.address, p.locationCode])
    storeId = lastId()
  }
  run(`UPDATE receipts SET pfrNumber = ?, issuedAt = ?, totalAmount = ?, currency = 'RSD', paymentMethod = ?, storeId = ?, type = ?,
    invoiceType = ?, status = 'FETCHED' WHERE id = ?`,
  [p.pfrNumber, p.issuedAt, p.totalAmount, p.paymentMethod, storeId, p.isRefund ? 'REFUND' : 'SALE', p.invoiceType, receiptId])
  // Items that already exist are never touched (they may carry my categories).
  if (Number(scalar('SELECT COUNT(*) FROM items WHERE receiptId = ?', [receiptId])) === 0) {
    p.items.forEach((it, i) => {
      const n = normalizeName(it.name)
      const rule = scalar('SELECT categoryId FROM category_rules WHERE pattern = ?', [n])
      run(`INSERT INTO items (receiptId, position, name, normalizedName, quantity, unitPrice, totalAmount, gtin, vatLabel, vatRateBp,
        categoryId, categorySource) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [receiptId, i, it.name, n, it.quantity, it.unitPrice, it.totalAmount, it.gtin, it.vatLabel, it.vatRateBp, rule, rule == null ? null : 'RULE'])
    })
  }
  return receiptId
}

/** Paid in cash: the cash account; otherwise the default one if none is set (Android: assignAfterDownload). */
function assignAccount(id: number) {
  const method = String(scalar('SELECT paymentMethod FROM receipts WHERE id = ?', [id]) ?? '')
  const cash = method === 'CASH' ? scalar("SELECT id FROM accounts WHERE kind = 'CASH' AND archived = 0 ORDER BY isDefault DESC, position LIMIT 1") : null
  if (cash != null) run('UPDATE receipts SET accountId = ? WHERE id = ?', [cash, id])
  else run('UPDATE receipts SET accountId = ? WHERE id = ? AND accountId IS NULL', [defaultAccount(), id])
}

let running: Promise<void> | null = null
let again = false

/** Downloads every waiting receipt (at start, when the network is back, after a scan). One run at a time. */
export function fetchPending(): Promise<void> {
  again = true
  if (!running) {
    // Cleared after the run, not inside it: a run with nothing to do finishes before it could be stored.
    running = (async () => {
      const tried = new Set<number>()
      while (again) {
        again = false
        for (const { id } of all<{ id: number }>("SELECT id FROM receipts WHERE status = 'PENDING' AND deletedAt IS NULL ORDER BY id")) {
          if (tried.has(id)) continue
          tried.add(id)
          if ((await fetchReceipt(id)) === 'RETRY' && !navigator.onLine) return
        }
      }
    })().finally(() => { running = null })
  }
  return running
}

/** "Try again" on a receipt whose download failed. */
export function retryDownload(id: number): Promise<FetchOutcome> {
  setStatus(id, 'PENDING')
  return fetchReceipt(id)
}
