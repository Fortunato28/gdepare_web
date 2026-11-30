// Times are UTC epoch millis, shown in Europe/Belgrade (like the Android app).
export const ZONE = 'Europe/Belgrade'

const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

export interface Parts { y: number; m: number; d: number; h: number; mi: number; s: number }

export function partsOf(t: number): Parts {
  const p: Record<string, number> = {}
  for (const x of partsFmt.formatToParts(new Date(t))) if (x.type !== 'literal') p[x.type] = Number(x.value)
  return { y: p.year, m: p.month, d: p.day, h: p.hour, mi: p.minute, s: p.second }
}

function offsetAt(t: number): number {
  const p = partsOf(t)
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(t / 1000) * 1000
}

/** Wall-clock time in Belgrade -> epoch millis. */
export function toEpoch(y: number, m: number, d: number, h = 0, mi = 0): number {
  const guess = Date.UTC(y, m - 1, d, h, mi)
  let t = guess - offsetAt(guess)
  const off2 = offsetAt(t)
  if (guess - off2 !== t) t = guess - off2
  return t
}

/** "2026-11-27" */
export function dayKey(t: number): string {
  const p = partsOf(t)
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
}

export function monthRange(y: number, m: number): [number, number] {
  const next = m === 12 ? [y + 1, 1] : [y, m + 1]
  return [toEpoch(y, m, 1), toEpoch(next[0], next[1], 1)]
}

export function hhmm(t: number): string {
  const p = partsOf(t)
  return `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`
}

/** For <input type=date> / <input type=time>. */
export function dateInput(t: number): string { return dayKey(t) }
export function timeInput(t: number): string { return hhmm(t) }
export function fromInputs(date: string, time: string): number {
  const [y, m, d] = date.split('-').map(Number)
  const [h, mi] = (time || '12:00').split(':').map(Number)
  return toEpoch(y, m, d, h, mi)
}
