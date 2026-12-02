// The database: the same SQLite schema as the Android app (Room schema 17), run in the browser by
// sql.js and saved to IndexedDB after every change. A fresh install starts from template.db, which the
// Android app's own code generates (same tables, starter data and Room identity), so an export from
// here opens on Android and back.
import { migrate, schemaOf } from './migrate'
import initSqlJs, { type Database, type SqlValue } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { idb } from './idb'

export const SCHEMA_VERSION = 17
const KEY = 'finance.db'

let SQL: Awaited<ReturnType<typeof initSqlJs>> | null = null
let db: Database | null = null
let dirty = false
let saving: Promise<void> | null = null
const listeners = new Set<() => void>()
const replacedListeners = new Set<() => void>()

/** Called after a restore swapped the database (e.g. starter category names follow the language again). */
export function onReplaced(l: () => void) { replacedListeners.add(l) }

export async function sqlite() {
  SQL ??= await initSqlJs({ locateFile: () => wasmUrl })
  return SQL
}

export async function openDatabase(): Promise<void> {
  const S = await sqlite()
  const saved = await idb.get<Uint8Array>('kv', KEY)
  if (saved) {
    db = new S.Database(saved)
    // Saved by an earlier version of this app: same migrations as on Android.
    if (schemaOf(db) < SCHEMA_VERSION && migrate(db, SCHEMA_VERSION)) await persistNow()
  } else {
    const r = await fetch(new URL('template.db', document.baseURI))
    if (!r.ok) throw new Error('template.db: HTTP ' + r.status)
    db = new S.Database(new Uint8Array(await r.arrayBuffer()))
    // A fresh install: the starter Cash account gets today's time.
    db.run('UPDATE accounts SET createdAt = ?', [Date.now()])
    await persistNow()
  }
}

export function getDb(): Database {
  if (!db) throw new Error('database not open')
  return db
}

export type Row = Record<string, SqlValue>

export function all<T = Row>(sql: string, params: SqlValue[] = []): T[] {
  const st = getDb().prepare(sql)
  try {
    st.bind(params)
    const out: T[] = []
    while (st.step()) out.push(st.getAsObject() as T)
    return out
  } finally {
    st.free()
  }
}

export function one<T = Row>(sql: string, params: SqlValue[] = []): T | null {
  return all<T>(sql, params)[0] ?? null
}

export function scalar(sql: string, params: SqlValue[] = []): SqlValue {
  const r = getDb().exec(sql, params)
  return r[0]?.values[0]?.[0] ?? null
}

/** Runs changes in one transaction, then saves and tells the screens. */
export function write<T>(fn: () => T): T {
  const d = getDb()
  d.run('BEGIN')
  try {
    const r = fn()
    d.run('COMMIT')
    changed()
    return r
  } catch (e) {
    d.run('ROLLBACK')
    throw e
  }
}

export function run(sql: string, params: SqlValue[] = []): void {
  getDb().run(sql, params)
}

export function lastId(): number {
  return Number(scalar('SELECT last_insert_rowid()'))
}

let version = 0
/** Grows with every change: a screen compares it to notice changes made while it was being shown. */
export function dbVersion(): number { return version }

function changed() {
  version++
  void persistNow()
  listeners.forEach((l) => l())
}

/**
 * Saves at once (not later: closing the app right after saving must not lose anything). Several
 * changes during one save are written together by the next one.
 */
export function persistNow(): Promise<void> {
  dirty = true
  saving ??= (async () => {
    try {
      while (dirty) {
        dirty = false
        await idb.put('kv', KEY, getDb().export())
      }
    } finally {
      saving = null
    }
  })()
  return saving
}

/** Everything saved (before an export or a restore). */
export async function flush(): Promise<void> {
  while (saving) await saving
}

/** Something outside the database changed (news, settings): screens refresh, nothing is saved. */
export function poke(): void {
  version++
  listeners.forEach((l) => l())
}

export function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The whole database file, as in Android's VACUUM INTO. */
export function exportBytes(): Uint8Array {
  return getDb().export()
}

/** Replaces the database (restore). */
export async function replaceWith(bytes: Uint8Array): Promise<void> {
  const S = await sqlite()
  await flush()
  db?.close()
  db = new S.Database(bytes)
  migrate(db, SCHEMA_VERSION)
  await persistNow()
  version++
  replacedListeners.forEach((l) => l())
  listeners.forEach((l) => l())
}
