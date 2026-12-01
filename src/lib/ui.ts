import { useEffect, useState } from 'preact/hooks'
import { subscribe, dbVersion } from './db'

/** Android stores colours as ARGB integers. */
export function argb(c: number | null | undefined, alpha?: number): string {
  if (c == null) return 'var(--c-highest)'
  const n = c >>> 0
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  return `rgba(${r},${g},${b},${alpha ?? ((n >>> 24) / 255)})`
}

/** Re-render when the database changes. */
export function useDb(): number {
  const [v, setV] = useState(dbVersion)
  useEffect(() => {
    const off = subscribe(() => setV(dbVersion()))
    // A change between drawing and subscribing (e.g. a download that finished meanwhile) is not missed.
    setV(dbVersion())
    return off
  }, [])
  return v
}

export function navigate(path: string) { location.hash = '#' + path }
export function back() { if (history.length > 1) history.back(); else navigate('/') }
