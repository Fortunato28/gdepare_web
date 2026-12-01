// Exchange rates (Android: RatesParser, CurrencyConverter, RatesUpdater). Rates are units of a currency per
// 1 EUR on a date, kept as decimal text; conversion is exact (integers), rounded half up.
import { all, run, write, scalar, dbVersion } from './db'
import { dayKey } from './time'

export const MAX_GAP_DAYS = 31
const SOURCE = 'fawazahmed0/currency-api'
const URLS = [
  (v: string) => `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${v}/v1/currencies/eur.json`,
  (v: string) => `https://${v}.currency-api.pages.dev/v1/currencies/eur.json`,
]

/** Decimal text -> [integer digits, scale]: "117.1714" -> [1171714n, 4]. */
function dec(s: string): [bigint, number] | null {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(s.trim())
  if (!m) return null
  return [BigInt(m[1] + (m[2] ?? '')), (m[2] ?? '').length]
}

/** {"date":"2026-11-20","eur":{"rsd":117.69,...}} -> date and rates (numbers kept as their JSON text). */
export function parseRates(body: string): { date: string; perEur: Map<string, string> } {
  const date = /"date"\s*:\s*"(\d{4}-\d{2}-\d{2})"/.exec(body)?.[1]
  const eur = /"eur"\s*:\s*\{([^}]*)\}/.exec(body)?.[1]
  if (!date || eur == null) throw new Error('Not a rates file')
  const perEur = new Map<string, string>([['EUR', '1']])
  for (const m of eur.matchAll(/"([a-z0-9]+)"\s*:\s*(\d+(?:\.\d+)?)(?:[eE]([+-]?\d+))?/g)) {
    if (m[3]) continue // exponent notation: only for odd crypto units, never for real currencies
    const d = dec(m[2])
    if (d && d[0] > 0n) perEur.set(m[1].toUpperCase(), m[2])
  }
  return { date, perEur }
}

const addDays = (key: string, n: number) => {
  const d = new Date(key + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export class Converter {
  private dates: string[]
  constructor(private byDate: Map<string, Map<string, string>>) {
    this.dates = [...byDate.keys()].sort()
  }
  get isEmpty() { return this.dates.length === 0 }

  /** The date whose rates are used: that day, else the closest earlier (≤ 31 days), else the closest later. */
  rateDate(date: string, from: string, to: string): string | null {
    if (from === to) return date
    const has = (d: string) => { const r = this.byDate.get(d); return !!r && r.has(from) && r.has(to) }
    if (has(date)) return date
    const lo = addDays(date, -MAX_GAP_DAYS), hi = addDays(date, MAX_GAP_DAYS)
    for (let i = this.dates.length - 1; i >= 0; i--) { const d = this.dates[i]; if (d < date && d >= lo && has(d)) return d; if (d < lo) break }
    for (const d of this.dates) if (d > date && d <= hi && has(d)) return d
    return null
  }

  /** [amount] in hundredths of [from] -> hundredths of [to] on [date] ("YYYY-MM-DD"), or null without a rate. */
  convert(amount: number, from: string, to: string, date: string): number | null {
    if (from === to) return amount
    const d = this.rateDate(date, from, to)
    if (!d) return null
    const r = this.byDate.get(d)!
    const f = dec(r.get(from)!), t = dec(r.get(to)!)
    if (!f || !t) return null
    // amount × to / from, as one fraction of integers.
    const num = BigInt(amount) * t[0] * 10n ** BigInt(f[1])
    const den = f[0] * 10n ** BigInt(t[1])
    const neg = num < 0n
    const a = neg ? -num : num
    let q = a / den
    if ((a % den) * 2n >= den) q += 1n
    return Number(neg ? -q : q)
  }
}

let cached: { version: number; conv: Converter } | null = null
/** All stored rates, rebuilt only when the database changed. */
export function converter(): Converter {
  const v = dbVersion()
  if (cached?.version === v) return cached.conv
  const byDate = new Map<string, Map<string, string>>()
  for (const r of all<{ date: string; code: string; perEur: string }>('SELECT date, code, perEur FROM exchange_rates')) {
    let m = byDate.get(r.date)
    if (!m) byDate.set(r.date, (m = new Map()))
    m.set(r.code, r.perEur)
  }
  cached = { version: v, conv: new Converter(byDate) }
  return cached.conv
}

/** A total in one currency; [approximate]: something was converted; [complete]: false if a rate was missing. */
export interface Converted { amount: number; currency: string; approximate: boolean; complete: boolean }

export function convertAll(rows: { amount: number; currency: string; at: number }[], to: string, conv = converter()): Converted {
  const out: Converted = { amount: 0, currency: to, approximate: false, complete: true }
  for (const r of rows) {
    if (r.currency === to) { out.amount += r.amount; continue }
    out.approximate = true
    const v = conv.convert(r.amount, r.currency, to, dayKey(r.at))
    if (v == null) out.complete = false
    else out.amount += v
  }
  return out
}

export function latestRatesDate(): string | null {
  const v = scalar('SELECT MAX(date) FROM exchange_rates')
  return v == null ? null : String(v)
}

async function get(url: string): Promise<string | null> {
  try {
    const r = await fetch(url)
    return r.ok ? await r.text() : null
  } catch { return null }
}

async function fetchAndStore(version: string, codes: Set<string>, have: Set<string>): Promise<boolean> {
  for (const u of URLS) {
    const body = await get(u(version))
    if (!body) continue
    let parsed: ReturnType<typeof parseRates>
    try { parsed = parseRates(body) } catch { continue }
    const now = Date.now()
    write(() => {
      for (const [code, v] of parsed.perEur) if (codes.has(code))
        run('INSERT OR REPLACE INTO exchange_rates (date, code, perEur, source, fetchedAt) VALUES (?, ?, ?, ?, ?)', [parsed.date, code, v, SOURCE, now])
    })
    have.add(parsed.date)
    return true
  }
  return false
}

let updating: Promise<boolean> | null = null

/**
 * Today's rates (once a day) and the rates of past purchases in another currency (Android: RatesUpdater).
 * Only the currencies in use are kept. Returns false if something could not be downloaded.
 */
export function updateRates(maxHistoricalDays = 30): Promise<boolean> {
  updating ??= (async () => {
    const codes = new Set(all<{ code: string }>('SELECT code FROM currencies UNION SELECT DISTINCT currency FROM receipts')
      .map((r) => r.code.toUpperCase()).concat('EUR'))
    const list = [...codes]
    // A date counts only if it has every currency of interest (a new currency makes older dates incomplete).
    const have = new Set(all<{ date: string }>(`SELECT date FROM exchange_rates WHERE code IN (${list.map(() => '?').join(',')})
      GROUP BY date HAVING COUNT(DISTINCT code) = ?`, [...list, list.length]).map((r) => r.date))
    const today = dayKey(Date.now())
    const yesterday = dayKey(Date.now() - 86_400_000)
    let ok = true
    if (![...have].some((d) => d >= yesterday)) ok = (await fetchAndStore('latest', codes, have)) && ok
    const shown = new Set(all<{ code: string }>('SELECT code FROM currencies WHERE isMain = 1 OR isShown = 1').map((r) => r.code))
    const missing = [...new Set(all<{ at: number; currency: string }>('SELECT COALESCE(issuedAt, createdAt) AS at, currency FROM receipts WHERE deletedAt IS NULL')
      .filter((m) => [...shown].some((s) => s !== m.currency)).map((m) => dayKey(m.at)))]
      .filter((d) => !have.has(d) && d < today).sort().reverse().slice(0, maxHistoricalDays)
    for (const d of missing) if (!have.has(d)) ok = (await fetchAndStore(d, codes, have)) && ok
    return ok
  })().finally(() => { updating = null })
  return updating
}
