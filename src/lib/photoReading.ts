// Receipts without a working QR code (Android: OcrRepository.process, AppContainer.applyRecognized).
// The phone's own text recognition first; the AI (if switched on) only when that reading is poor. If the
// receipt turns out to be one already saved (the same receipt photographed again), its photos join that one.
import { all, one, run, write, scalar } from './db'
import { idb } from './idb'
import { normalizeName } from './serbian'
import { dayKey, partsOf, toEpoch } from './time'
import { parseReceiptText, goodEnough, type ReceiptDraft } from './receiptText'
import { recognize, ENGINE, LANGUAGES } from './ocr'
import { aiSettings, readReceipt, pauseAfter, parseReading } from './ai'
import { guessShopName, autoCategorize } from './autocat'

export const AI_ENGINE_PREFIX = 'ai '
const reading = new Set<number>()
const listeners = new Set<() => void>()
export const isReading = (id: number) => reading.has(id)
export function onReading(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } }
const changed = () => listeners.forEach((l) => l())

const atOf = (date: string | null, time?: string | null) => {
  if (!date) return null
  const [y, m, d] = date.split('-').map(Number)
  const [h, mi] = (time ?? '12:00').split(':').map(Number)
  return toEpoch(y, m, d, h, mi)
}

function insertOcr(receiptId: number, text: string, engine: string, languages: string, d: ReceiptDraft) {
  write(() => run('INSERT INTO ocr_results (receiptId, text, engine, languages, total, currency, date, shop, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [receiptId, text, engine, languages, d.total, d.currency, atOf(d.date, d.time), d.shop, Date.now()]))
}

const norm = (s: string | null | undefined) => { const v = s?.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return v && v.length >= 3 ? v : null }

/** Same receipt: the same receipt number, or the same time (±2 min), or (photo receipts) the same shop. */
export function isSame(c: { status: string; issuedAt: number | null; note: string | null }, d: ReceiptDraft, invoice: string | null, otherInvoice: string | null): boolean {
  const a = norm(invoice), b = norm(otherInvoice)
  if (a && b) return a === b
  if (d.time && c.issuedAt != null) {
    const p = partsOf(c.issuedAt)
    const other = p.h * 60 + p.mi
    if (other !== 12 * 60) {
      const [h, m] = d.time.split(':').map(Number)
      return Math.abs(h * 60 + m - other) <= 2
    }
  }
  if (c.status === 'FETCHED') return false
  const shop = norm(d.shop)
  return shop != null && shop === norm(c.note)
}

function sameReceipt(receiptId: number, d: ReceiptDraft, invoice: string | null): number | null {
  if (d.total == null || !d.date) return null
  const from = atOf(d.date, '00:00')!, to = from + 86_400_000 + 3_600_000 // the next midnight (with a DST hour to spare)
  const candidates = all<{ id: number; status: string; issuedAt: number | null; note: string | null; pfrNumber: string | null }>(
    `SELECT id, status, issuedAt, note, pfrNumber FROM receipts WHERE id != ? AND deletedAt IS NULL AND totalAmount = ? AND currency = ?
     AND issuedAt >= ? AND issuedAt < ? AND source IN ('CAMERA', 'GALLERY') AND status IN ('RECOGNIZED', 'MANUAL', 'FETCHED') ORDER BY id`,
    [receiptId, d.total, d.currency ?? 'RSD', from, to]).filter((c) => c.issuedAt != null && dayKey(c.issuedAt) === d.date)
  for (const c of candidates) {
    let other = c.pfrNumber
    if (!other) {
      const last = one<{ text: string; engine: string }>('SELECT text, engine FROM ocr_results WHERE receiptId = ? ORDER BY id DESC LIMIT 1', [c.id])
      if (last?.engine.startsWith(AI_ENGINE_PREFIX)) other = parseReading(last.text)?.draft.invoiceNumber ?? null
    }
    if (isSame(c, d, invoice, other)) return c.id
  }
  return null
}

function mergeInto(from: number, into: number) {
  write(() => {
    const shift = Number(scalar('SELECT COALESCE(MAX(position) + 1, 0) FROM receipt_photos WHERE receiptId = ?', [into]))
    run('UPDATE receipt_photos SET receiptId = ?, position = position + ? WHERE receiptId = ?', [into, shift, from])
    run('UPDATE ocr_results SET receiptId = ? WHERE receiptId = ?', [into, from])
    run('UPDATE receipts SET deletedAt = ? WHERE id = ?', [Date.now(), from])
  })
}

/** Fills the receipt from what was read: shown as "from photo", checked by me later (Android: applyRecognized). */
function apply(id: number, d: ReceiptDraft) {
  const total = d.total
  if (total == null) return
  const ruleFor = (name: string) => { const v = scalar('SELECT categoryId FROM category_rules WHERE pattern = ?', [normalizeName(name)]); return v == null ? null : Number(v) }
  const shopName = d.shop ? guessShopName(d.shop) : null
  const shopGuess = shopName == null ? null : scalar(`SELECT id FROM categories WHERE archived = 0 AND (name = ? OR stableKey LIKE '%' || ?) LIMIT 1`,
    [shopName, shopName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')])
  const useItems = d.items.length > 0 && Math.abs(d.items.reduce((s, i) => s + i.total, 0) - total) <= total / 100
  const currency = d.currency ?? String(scalar('SELECT code FROM currencies WHERE isDefault = 1 LIMIT 1') ?? 'RSD')
  const account = scalar('SELECT id FROM accounts WHERE isDefault = 1 AND archived = 0 LIMIT 1')
  write(() => {
    run(`UPDATE receipts SET totalAmount = ?, currency = ?, issuedAt = COALESCE(?, issuedAt, createdAt),
      note = CASE WHEN status = 'RECOGNIZED' THEN ? ELSE COALESCE(note, ?) END, accountId = COALESCE(accountId, ?), status = 'RECOGNIZED'
      WHERE id = ? AND status IN ('NO_QR', 'RECOGNIZED')`, [total, currency, atOf(d.date, d.time), d.shop, d.shop, account, id])
    if (Number(scalar('SELECT changes()')) === 0) return
    const existing = all<{ categorySource: string | null }>('SELECT categorySource FROM items WHERE receiptId = ?', [id])
    if (existing.length && existing.every((i) => i.categorySource !== 'MANUAL')) run('DELETE FROM items WHERE receiptId = ?', [id])
    if (Number(scalar('SELECT COUNT(*) FROM items WHERE receiptId = ?', [id])) > 0) return
    if (useItems) d.items.forEach((it, i) => {
      const c = ruleFor(it.name)
      run(`INSERT INTO items (receiptId, position, name, normalizedName, quantity, unitPrice, totalAmount, categoryId, categorySource)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, i, it.name, normalizeName(it.name), it.quantity, it.unitPrice, it.total, c, c == null ? null : 'RULE'])
    })
    else run(`INSERT INTO items (receiptId, position, name, quantity, unitPrice, totalAmount, categoryId, categorySource)
      VALUES (?, 0, ?, 1000, ?, ?, ?, ?)`, [id, d.shop ?? 'Receipt', total, total, shopGuess, shopGuess == null ? null : 'AUTO'])
  })
  void autoCategorize()
}

export type ReadOutcome = 'DONE' | 'SKIPPED' | 'NO_MODELS'

/**
 * Reads the photos of a receipt without QR. [force]: "Read again" by hand (the AI pause after an error is ignored).
 */
export async function readPhotos(receiptId: number, force = false): Promise<ReadOutcome> {
  const status = scalar('SELECT status FROM receipts WHERE id = ?', [receiptId])
  if (status !== 'NO_QR' && status !== 'RECOGNIZED') return 'SKIPPED'
  if (reading.has(receiptId)) return 'SKIPPED'
  reading.add(receiptId)
  changed()
  try {
    const paths = all<{ relativePath: string }>('SELECT relativePath FROM receipt_photos WHERE receiptId = ? ORDER BY position', [receiptId])
    const jpegs = (await Promise.all(paths.map((p) => idb.get<Uint8Array>('photos', p.relativePath)))).filter((b): b is Uint8Array => !!b)
    if (!jpegs.length) return 'SKIPPED'
    let draft: ReceiptDraft | null = null
    let modelsMissing = false
    try {
      const texts = await recognize(jpegs)
      if (texts.length) {
        draft = parseReceiptText(texts, dayKey(Date.now()))
        insertOcr(receiptId, texts.join('\n\n----\n\n'), ENGINE, LANGUAGES, draft)
      }
    } catch { modelsMissing = true }
    let invoice: string | null = null
    if (!draft || !goodEnough(draft)) {
      const ai = aiSettings.readPhotos && aiSettings.enabled && (force || Date.now() >= aiSettings.pausedUntil)
      if (ai) {
        try {
          const r = await readReceipt(jpegs)
          aiSettings.pausedUntil = 0
          aiSettings.lastStatus = `OK: receipt read (${r?.model ?? '?'})`
          if (r) {
            insertOcr(receiptId, r.answer, AI_ENGINE_PREFIX + (r.model ?? '?'), '', r.draft)
            draft = r.draft
            invoice = r.draft.invoiceNumber ?? null
          }
        } catch (e) {
          aiSettings.pausedUntil = Date.now() + pauseAfter(e)
          aiSettings.lastStatus = 'Error: ' + (e instanceof Error ? e.message : String(e))
        }
      }
    }
    if (!draft) return modelsMissing ? 'NO_MODELS' : 'SKIPPED'
    if (draft.total == null) return 'DONE'
    const target = sameReceipt(receiptId, draft, invoice)
    if (target != null) { mergeInto(receiptId, target); apply(target, draft) } else apply(receiptId, draft)
    return 'DONE'
  } finally {
    reading.delete(receiptId)
    changed()
  }
}

/** "Looks right": the reading is confirmed; it becomes a normal expense. */
export function confirmReading(id: number): void {
  write(() => run("UPDATE receipts SET status = 'MANUAL' WHERE id = ? AND status = 'RECOGNIZED'", [id]))
}
