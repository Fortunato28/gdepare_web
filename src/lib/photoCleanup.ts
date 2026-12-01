// Photo cleanup by age (Android: PhotoCleaner). Only photos of receipts downloaded from the tax office
// (status FETCHED: their data is already saved) and older than the chosen time; never photos of receipts
// without QR, waiting or failed ones, or manual ones. The file first, then the database row.
import { all, run, write } from './db'
import { idb } from './idb'
import { prefs } from './prefs'

export function cleanupCandidates(months: number, now = Date.now()): { id: number; relativePath: string }[] {
  if (months <= 0) return []
  const d = new Date(now)
  d.setMonth(d.getMonth() - months)
  return all(`SELECT p.id, p.relativePath FROM receipt_photos p JOIN receipts r ON r.id = p.receiptId
    WHERE r.status = 'FETCHED' AND p.takenAt < ?`, [d.getTime()])
}

/** Deletes the old photos; returns how many. */
export async function cleanUpPhotos(months = prefs.photoKeepMonths): Promise<number> {
  const list = cleanupCandidates(months)
  for (const p of list) {
    await idb.del('photos', p.relativePath)
    write(() => run('DELETE FROM receipt_photos WHERE id = ?', [p.id]))
  }
  return list.length
}

/** Once a month (the first start in a new month), if a keeping time is chosen. */
export function monthlyCleanup(): void {
  const month = new Date().toISOString().slice(0, 7)
  if (prefs.photoKeepMonths <= 0 || prefs.lastCleanupMonth === month) return
  prefs.lastCleanupMonth = month
  void cleanUpPhotos()
}
