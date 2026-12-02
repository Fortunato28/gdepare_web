// Export and restore, in the same zip format as the Android app (Exporter / Restorer):
// finance.db, receipts/<photo>, export.json, README.txt. Files from either app restore in the other.
import { zipSync, unzipSync, type Zippable } from 'fflate'
import { exportBytes, flush, replaceWith, sqlite, SCHEMA_VERSION } from './db'
import { MIN_SCHEMA } from './migrate'
import { idb } from './idb'

export const APP_VERSION = '0.1.0'
const PHOTO_DIR = 'receipts/'
const BEFORE = 'before-restore:'
const LAST_EXPORT = 'last-export'

const README = `GdePare export

finance.db   - the whole database (SQLite). Open with any SQLite tool, e.g. \`sqlite3 finance.db\`.
               Money is stored as whole cents (1 RSD = 100), times as UTC epoch milliseconds.
receipts/    - all receipt photos; receipt_photos.relativePath in the database points to them.
export.json  - app version, database schema version, when the export was made.

Nothing in this file was sent anywhere by GdePare. Keep it somewhere safe.
`

export async function makeExport(): Promise<{ name: string; bytes: Uint8Array }> {
  await flush()
  const files: Zippable = { 'finance.db': [exportBytes(), { level: 6 }] }
  const paths = (await idb.keys('photos')).filter((k) => k.startsWith(PHOTO_DIR)).sort()
  for (const p of paths) {
    const b = await idb.get<Uint8Array>('photos', p)
    if (b) files[p] = [b, { level: 0 }] // JPEGs are already compressed
  }
  const now = new Date()
  files['export.json'] = new TextEncoder().encode(JSON.stringify({
    app: 'GdePare', platform: 'web', versionName: APP_VERSION, schemaVersion: SCHEMA_VERSION,
    createdAt: now.toISOString(), database: 'finance.db', photos: paths.length,
  }, null, 2) + '\n')
  files['README.txt'] = new TextEncoder().encode(README)
  const bytes = zipSync(files)
  const pad = (n: number) => String(n).padStart(2, '0')
  const name = `GdePare-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}.zip`
  await idb.put('kv', LAST_EXPORT, now.getTime())
  return { name, bytes }
}

export async function lastExportAt(): Promise<number | null> {
  return (await idb.get<number>('kv', LAST_EXPORT)) ?? null
}

export type Check =
  | { ok: true; createdAt: number | null; expenses: number; photos: number; staged: Staged }
  | { ok: false; reason: 'not_backup' | 'newer' | 'older' | 'damaged' }

export interface Staged { db: Uint8Array; photos: Record<string, Uint8Array> }

const safeName = (n: string) => n.length > 0 && !n.includes('/') && !n.includes('\\') && n !== '.' && n !== '..'

/** Unpacks and checks an export; nothing here is changed. */
export async function checkExport(zip: Uint8Array): Promise<Check> {
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(zip, {
      filter: (f) => f.name === 'finance.db' || f.name === 'export.json' ||
        (f.name.startsWith(PHOTO_DIR) && safeName(f.name.slice(PHOTO_DIR.length))),
    })
  } catch {
    return { ok: false, reason: 'not_backup' }
  }
  const dbBytes = entries['finance.db']
  if (!dbBytes) return { ok: false, reason: 'not_backup' }
  const S = await sqlite()
  let expenses = 0
  try {
    const d = new S.Database(dbBytes)
    try {
      const integrity = d.exec('PRAGMA integrity_check')[0]?.values[0]?.[0]
      if (integrity !== 'ok') return { ok: false, reason: 'damaged' }
      const tables = new Set((d.exec("SELECT name FROM sqlite_master WHERE type = 'table'")[0]?.values ?? []).map((r) => String(r[0])))
      if (!['receipts', 'items', 'categories', 'room_master_table'].every((x) => tables.has(x))) return { ok: false, reason: 'not_backup' }
      const version = Number(d.exec('PRAGMA user_version')[0]?.values[0]?.[0] ?? 0)
      if (version < 1) return { ok: false, reason: 'not_backup' }
      if (version > SCHEMA_VERSION) return { ok: false, reason: 'newer' }
      // Recent older schemas are migrated here like on Android; very old ones only by the Android app.
      if (version < MIN_SCHEMA) return { ok: false, reason: 'older' }
      expenses = Number(d.exec('SELECT COUNT(*) FROM receipts WHERE deletedAt IS NULL')[0]?.values[0]?.[0] ?? 0)
    } finally {
      d.close()
    }
  } catch {
    return { ok: false, reason: 'damaged' }
  }
  let createdAt: number | null = null
  try {
    const info = JSON.parse(new TextDecoder().decode(entries['export.json']))
    createdAt = info.createdAt ? Date.parse(info.createdAt) : null
  } catch { /* no info: fine */ }
  const photos: Record<string, Uint8Array> = {}
  for (const [k, v] of Object.entries(entries)) if (k.startsWith(PHOTO_DIR) && k.length > PHOTO_DIR.length) photos[k] = v
  return { ok: true, createdAt, expenses, photos: Object.keys(photos).length, staged: { db: dbBytes, photos } }
}

async function currentData(): Promise<Staged> {
  await flush()
  const photos: Record<string, Uint8Array> = {}
  for (const k of await idb.keys('photos')) {
    if (!k.startsWith(PHOTO_DIR)) continue
    const b = await idb.get<Uint8Array>('photos', k)
    if (b) photos[k] = b
  }
  return { db: exportBytes(), photos }
}

async function swapIn(data: Staged): Promise<void> {
  for (const k of await idb.keys('photos')) if (k.startsWith(PHOTO_DIR)) await idb.del('photos', k)
  for (const [k, v] of Object.entries(data.photos)) await idb.put('photos', k, v)
  await replaceWith(data.db)
}

/** The current data is put aside (can be brought back), then the export replaces it. */
export async function applyRestore(staged: Staged): Promise<void> {
  const aside = await currentData()
  await idb.put('kv', BEFORE + Date.now(), aside)
  await swapIn(staged)
}

export interface SavedCopy { key: string; createdAt: number; bytes: number }

export async function savedCopies(): Promise<SavedCopy[]> {
  const out: SavedCopy[] = []
  for (const k of await idb.keys('kv')) {
    if (!k.startsWith(BEFORE)) continue
    const v = await idb.get<Staged>('kv', k)
    if (!v) continue
    const bytes = v.db.length + Object.values(v.photos).reduce((s, p) => s + p.length, 0)
    out.push({ key: k, createdAt: Number(k.slice(BEFORE.length)), bytes })
  }
  return out.sort((a, b) => b.createdAt - a.createdAt)
}

/** "Bring it back": swaps the copy with the current data (which is put aside in turn). */
export async function bringBack(key: string): Promise<void> {
  const copy = await idb.get<Staged>('kv', key)
  if (!copy) return
  // Nothing is deleted before both sides are safe: if the page closes halfway, both copies still exist.
  const aside = await currentData()
  await idb.put('kv', BEFORE + Date.now(), aside)
  await swapIn(copy)
  await idb.del('kv', key)
}

export async function deleteCopy(key: string): Promise<void> {
  await idb.del('kv', key)
}
