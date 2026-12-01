// Sharing my corrections with the GdePare catalog (Android: SharedCatalog.queue / sendQueued). On by default,
// switchable in AI product recognition. Only names of real products (on a tax-office receipt) are shared,
// never what I typed for a manual expense; anonymous: a random install ID the collector only keeps hashed.
import { all, one, run, write } from './db'

/** The collector accepts browsers only from the published web app; local copies and tests (unless they set
 * their own collector) never send anything. */
function collector(): string | null {
  const override = (() => { try { return localStorage.getItem('gdepare.catalog.collector') } catch { return null } })()
  if (override) return override
  return location.origin === 'https://fortunato28.github.io' ? 'https://gdepare-catalog.gdepare.workers.dev' : null
}
const K = 'gdepare.catalog.'
const get = (k: string) => { try { return localStorage.getItem(K + k) } catch { return null } }
const put = (k: string, v: string) => { try { localStorage.setItem(K + k, v) } catch { /* */ } }

export const catalogShare = {
  get enabled(): boolean { return get('share') !== '0' },
  set enabled(v: boolean) { put('share', v ? '1' : '0') },
  get lastStatus(): string | null { return get('status') },
}

function installId(): string {
  let id = get('install')
  if (!id) { id = crypto.randomUUID(); put('install', id) }
  return id
}

/** The stable key of a category (my own subcategory: its parent's). */
function keyOf(categoryId: number): string | null {
  const r = one<{ k: string | null }>('SELECT COALESCE(c.stableKey, p.stableKey) AS k FROM categories c LEFT JOIN categories p ON p.id = c.parentId WHERE c.id = ?', [categoryId])
  return r?.k ?? null
}

/** A product name as on a tax-office receipt, with its barcode, if any receipt has it. */
function fiscalProduct(normalizedName: string): { gtin: string | null } | null {
  return one<{ gtin: string | null }>(`SELECT MAX(i.gtin) AS gtin FROM items i JOIN receipts r ON r.id = i.receiptId
    WHERE i.normalizedName = ? AND r.status = 'FETCHED' HAVING COUNT(*) > 0`, [normalizedName])
}

/** My category for a product name: queued for the catalog if it is a real product name and sharing is on. */
export function queueCorrection(normalizedName: string | null, categoryId: number, origin: 'manual' | 'ai' = 'manual'): void {
  if (!catalogShare.enabled || !normalizedName || normalizedName.startsWith('wallet:')) return
  const p = fiscalProduct(normalizedName)
  const key = keyOf(categoryId)
  if (!p || !key) return
  write(() => run('INSERT INTO catalog_outbox (normalizedName, gtin, categoryKey, origin, createdAt) VALUES (?, ?, ?, ?, ?)',
    [normalizedName, p.gtin, key, origin, Date.now()]))
  void sendQueued()
}

let sending: Promise<void> | null = null

/** Sends what is waiting, 100 at a time; what can't be sent waits for the next time. */
export function sendQueued(): Promise<void> {
  sending ??= (async () => {
    const url = collector()
    if (!url || !catalogShare.enabled || !navigator.onLine) return
    for (;;) {
      const batch = all<{ id: number; normalizedName: string; gtin: string | null; categoryKey: string; origin: string }>(
        'SELECT id, normalizedName, gtin, categoryKey, origin FROM catalog_outbox ORDER BY id LIMIT 100')
      if (!batch.length) return
      let ok = false
      try {
        const r = await fetch(`${url}/submit`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ install: installId(), items: batch.map((b) => ({ name: b.normalizedName, ...(b.gtin ? { gtin: b.gtin } : {}), category: b.categoryKey, origin: b.origin })) }),
        })
        ok = r.ok
      } catch { ok = false }
      if (!ok) { put('status', `Waiting to send ${batch.length}+ correction(s)`); return }
      write(() => run('DELETE FROM catalog_outbox WHERE id <= ?', [batch[batch.length - 1].id]))
      put('status', 'Sent corrections to the shared catalog')
    }
  })().finally(() => { sending = null })
  return sending
}
