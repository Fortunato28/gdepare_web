// A tiny key-value store on IndexedDB: the database file and the receipt photos live here.
const DB_NAME = 'gdepare'
const STORES = ['kv', 'photos'] as const
type Store = (typeof STORES)[number]

let opening: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1)
    r.onupgradeneeded = () => STORES.forEach((s) => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s))
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  return opening
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

async function tx(store: Store, mode: IDBTransactionMode) {
  return (await open()).transaction(store, mode).objectStore(store)
}

export const idb = {
  async get<T>(store: Store, key: string): Promise<T | undefined> {
    return req((await tx(store, 'readonly')).get(key)) as Promise<T | undefined>
  },
  async put(store: Store, key: string, value: unknown): Promise<void> {
    const s = await tx(store, 'readwrite')
    await req(s.put(value, key))
    await new Promise<void>((resolve, reject) => {
      s.transaction.oncomplete = () => resolve()
      s.transaction.onerror = () => reject(s.transaction.error)
      s.transaction.onabort = () => reject(s.transaction.error)
    })
  },
  async del(store: Store, key: string): Promise<void> {
    await req((await tx(store, 'readwrite')).delete(key))
  },
  async keys(store: Store): Promise<string[]> {
    return (await req((await tx(store, 'readonly')).getAllKeys())).map(String)
  },
}
