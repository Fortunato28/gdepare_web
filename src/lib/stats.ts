// Statistics (Android: StatsCalculator, StatsDao). Pure functions over plain item rows; all amounts in one
// currency, converted at each purchase's day rate.
import { all } from './db'
import { dayKey, partsOf } from './time'
import { plusDays, plusMonths } from './recurring'
import type { Converter } from './rates'
import { cleanShop } from './money'

export type PeriodKind = 'WEEK' | 'MONTH' | 'YEAR' | 'CUSTOM'
/** Inclusive date range, "YYYY-MM-DD". */
export interface Period { kind: PeriodKind; from: string; to: string }

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000)
export const periodDays = (p: Period) => daysBetween(p.from, p.to) + 1
const weekday = (d: string) => ((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7) + 1 // Mon = 1 … Sun = 7

export function periodOf(kind: PeriodKind, anchor: string): Period {
  const y = Number(anchor.slice(0, 4))
  switch (kind) {
    case 'WEEK': { const from = plusDays(anchor, 1 - weekday(anchor)); return { kind, from, to: plusDays(from, 6) } }
    case 'MONTH': { const from = `${anchor.slice(0, 7)}-01`; return { kind, from, to: plusDays(plusMonths(from, 1), -1) } }
    case 'YEAR': return { kind, from: `${y}-01-01`, to: `${y}-12-31` }
    default: return { kind, from: anchor, to: anchor }
  }
}

export function previousPeriod(p: Period): Period {
  switch (p.kind) {
    case 'WEEK': return periodOf('WEEK', plusDays(p.from, -7))
    case 'MONTH': return periodOf('MONTH', plusMonths(p.from, -1))
    case 'YEAR': return periodOf('YEAR', plusMonths(p.from, -12))
    default: { const n = periodDays(p); return { kind: p.kind, from: plusDays(p.from, -n), to: plusDays(p.from, -1) } }
  }
}
export function nextPeriod(p: Period): Period {
  switch (p.kind) {
    case 'WEEK': return periodOf('WEEK', plusDays(p.from, 7))
    case 'MONTH': return periodOf('MONTH', plusMonths(p.from, 1))
    case 'YEAR': return periodOf('YEAR', plusMonths(p.from, 12))
    default: { const n = periodDays(p); return { kind: p.kind, from: plusDays(p.to, 1), to: plusDays(p.to, n) } }
  }
}
const inPeriod = (d: string, p: Period) => d >= p.from && d <= p.to

export interface StatItemRow {
  receiptId: number; at: number; name: string; normalizedName: string | null; quantity: number; unitPrice: number; totalAmount: number
  vatRateBp: number | null; categoryId: number | null; currency: string; type: string; source: string; storeName: string | null
  merchantName: string | null; note: string | null; accountId: number | null; paymentMethod: string | null
}

/** Every item of every receipt not in the trash. */
export function statItems(): StatItemRow[] {
  return all<StatItemRow>(`SELECT i.receiptId, COALESCE(r.issuedAt, r.createdAt) AS at, i.name, i.normalizedName, i.quantity,
    i.unitPrice, i.totalAmount, i.vatRateBp, i.categoryId, r.currency, r.type, r.source, s.name AS storeName, m.name AS merchantName,
    r.note, r.accountId, r.paymentMethod
    FROM items i JOIN receipts r ON r.id = i.receiptId LEFT JOIN stores s ON s.id = r.storeId LEFT JOIN merchants m ON m.id = s.merchantId
    WHERE r.deletedAt IS NULL AND i.notMine = 0`)
}

export interface Bucket { label: string; from: string; amount: number }
export interface Share { key: number | null; name: string; icon: string | null; color: number | null; amount: number; hasChildren: boolean }
export interface TopItem { name: string; count: number; amount: number; priceChangePct: number | null; icon: string | null; color: number | null }
export interface ShopStat { name: string; visits: number; amount: number; average: number }
export interface BigPurchase { receiptId: number; title: string; at: number; amount: number }
export interface CategoryInfo { id: number; name: string; icon: string | null; color: number | null; parentId: number | null }
export interface AccountInfo { id: number; name: string; icon: string | null; color: number | null }
export interface RecurringInfo { amount: number; currency: string; frequency: string; interval: number; paused: number }

export interface Stats {
  period: Period; currency: string; total: number; previousTotal: number; incomplete: boolean; receipts: number
  dailyAverage: number; forecast: number | null; buckets: Bucket[]; categories: Share[]; topByCount: TopItem[]; topByAmount: TopItem[]
  shops: ShopStat[]; accounts: Share[]; cashVsCard: [string, number][]; weekdays: number[]; weekHours: number[][]; vat: number
  biggest: BigPurchase[]; subscriptionsMonthly: number; uncategorizedAmount: number
}

interface Row { src: StatItemRow; date: string; amount: number; unitPrice: number }

export function computeStats(o: {
  items: StatItemRow[]; period: Period; currency: string; converter: Converter; categories: CategoryInfo[]; accounts: AccountInfo[]
  recurring: RecurringInfo[]; drillCategory?: number | null; today?: string; monthLabel?: (m: number) => string; weekdayLabel?: (d: number) => string
}): Stats {
  const { period, currency, converter } = o
  const today = o.today ?? dayKey(Date.now())
  let incomplete = false
  const convert = (p: Period): Row[] => {
    const out: Row[] = []
    for (const r of o.items) {
      const d = dayKey(r.at)
      if (!inPeriod(d, p)) continue
      const sign = r.type === 'REFUND' ? -1 : 1
      const amount = converter.convert(r.totalAmount, r.currency, currency, d)
      const unit = converter.convert(r.unitPrice, r.currency, currency, d)
      if (amount == null || unit == null) { incomplete = true; continue }
      out.push({ src: r, date: d, amount: sign * amount, unitPrice: unit })
    }
    return out
  }
  const sum = (rs: Row[]) => rs.reduce((s, r) => s + r.amount, 0)
  const rows = convert(period)
  const prev = sum(convert(previousPeriod(period)))
  const total = sum(rows)
  const receipts = new Set(rows.map((r) => r.src.receiptId)).size

  const lastDay = period.to < today ? period.to : today
  const days = periodDays(period)
  const elapsed = lastDay < period.from ? days : daysBetween(period.from, lastDay) + 1
  const dailyAverage = elapsed > 0 ? Math.trunc(total / elapsed) : 0
  const forecast = period.kind !== 'CUSTOM' && inPeriod(today, period) && elapsed < days ? Math.trunc(total * days / elapsed) : null

  const catById = new Map(o.categories.map((c) => [c.id, c]))
  const topLevel = (id: number | null) => (id == null ? null : catById.get(id)?.parentId ?? id)
  const group = <K,>(rs: Row[], key: (r: Row) => K) => { const m = new Map<K, Row[]>(); for (const r of rs) { const k = key(r); m.set(k, [...(m.get(k) ?? []), r]) } return m }
  const shareOf = (id: number | null, rs: Row[], hasChildren: boolean): Share => {
    const c = id == null ? undefined : catById.get(id)
    return { key: id, name: c?.name ?? '', icon: c?.icon ?? null, color: c?.color ?? null, amount: sum(rs), hasChildren }
  }
  const categories = (o.drillCategory == null
    ? [...group(rows, (r) => topLevel(r.src.categoryId))].map(([id, rs]) => shareOf(id, rs, o.categories.some((c) => c.parentId === id)))
    : [...group(rows.filter((r) => topLevel(r.src.categoryId) === o.drillCategory), (r) => r.src.categoryId)].map(([id, rs]) => shareOf(id, rs, false))
  ).sort((a, b) => b.amount - a.amount)

  // Every expense counts, typed by hand too: receipt items by normalised name, the rest by the name as written.
  const itemKey = (r: Row) =>
    r.src.normalizedName != null && !r.src.normalizedName.startsWith('wallet:') ? r.src.normalizedName : r.src.name.trim().toLowerCase().replace(/\s+/g, ' ')
  const byItem = group(rows.filter((r) => itemKey(r) !== ''), itemKey)
  const topItems: TopItem[] = [...byItem.values()].map((rs) => {
    const sorted = [...rs].sort((a, b) => a.src.at - b.src.at)
    const first = sorted[0], last = sorted[sorted.length - 1]
    const change = sorted.length >= 2 && first.unitPrice > 0 ? Math.trunc((last.unitPrice - first.unitPrice) * 100 / first.unitPrice) : null
    const cat = last.src.categoryId == null ? undefined : catById.get(last.src.categoryId)
    return { name: last.src.name.trim(), count: new Set(rs.map((r) => r.src.receiptId)).size, amount: sum(rs), priceChangePct: change, icon: cat?.icon ?? null, color: cat?.color ?? null }
  })

  const byReceipt = group(rows, (r) => r.src.receiptId)
  const titleOf = (r: StatItemRow) => cleanShop(r.storeName) ?? r.note ?? (r.categoryId != null ? catById.get(r.categoryId)?.name : undefined) ?? r.name
  const shopGroups = new Map<string, Row[][]>()
  for (const rs of byReceipt.values()) {
    const s = rs[0].src
    if (s.storeName == null && s.merchantName == null) continue
    const name = cleanShop(s.storeName) ?? s.merchantName!
    shopGroups.set(name, [...(shopGroups.get(name) ?? []), rs])
  }
  const shops = [...shopGroups].map(([name, list]) => {
    const amount = list.reduce((s, rs) => s + sum(rs), 0)
    return { name, visits: list.length, amount, average: list.length ? Math.trunc(amount / list.length) : 0 }
  }).sort((a, b) => b.amount - a.amount)

  const accById = new Map(o.accounts.map((a) => [a.id, a]))
  const accounts = [...group(rows, (r) => r.src.accountId)].map(([id, rs]): Share => {
    const a = id == null ? undefined : accById.get(id)
    return { key: id, name: a?.name ?? '', icon: a?.icon ?? null, color: a?.color ?? null, amount: sum(rs), hasChildren: false }
  }).sort((a, b) => b.amount - a.amount)

  const cash = new Map<string, number>()
  for (const rs of byReceipt.values()) {
    const m = rs[0].src.paymentMethod ?? ''
    const k = m.includes('CASH') ? 'CASH' : m.includes('CARD') ? 'CARD' : 'OTHER'
    cash.set(k, (cash.get(k) ?? 0) + sum(rs))
  }
  const cashVsCard = [...cash].sort((a, b) => b[1] - a[1])

  const weekdays = [1, 2, 3, 4, 5, 6, 7].map((d) => sum(rows.filter((r) => weekday(r.date) === d)))
  const weekHours = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  for (const r of rows) {
    if (r.src.source === 'RECURRING') continue // their time is made up
    const p = partsOf(r.src.at)
    weekHours[weekday(r.date) - 1][p.h] += r.amount
  }
  const vat = rows.reduce((s, r) => s + (r.src.vatRateBp != null ? Math.trunc(r.amount * r.src.vatRateBp / (10_000 + r.src.vatRateBp)) : 0), 0)
  const biggest = [...byReceipt].map(([id, rs]) => ({ receiptId: id, title: titleOf(rs[0].src), at: rs[0].src.at, amount: sum(rs) }))
    .sort((a, b) => b.amount - a.amount).slice(0, 5)
  const subscriptionsMonthly = o.recurring.filter((r) => !r.paused).reduce((s, r) => {
    const n = Math.max(1, r.interval)
    const perMonth = r.frequency === 'MONTHLY' ? r.amount / n : r.frequency === 'WEEKLY' ? r.amount * 52 / 12 / n
      : r.frequency === 'YEARLY' ? r.amount / 12 / n : r.amount * 365 / 12 / n
    return s + (converter.convert(Math.trunc(perMonth), r.currency, currency, today) ?? 0)
  }, 0)

  // Columns: days (week, month, custom up to ~2 months) or months (year, longer custom).
  const buckets: Bucket[] = []
  if (period.kind === 'YEAR' || days > 62) {
    for (let m = `${period.from.slice(0, 7)}-01`; m <= period.to; m = plusMonths(m, 1)) {
      const key = m.slice(0, 7)
      buckets.push({ label: o.monthLabel?.(Number(key.slice(5))) ?? key.slice(5), from: m, amount: sum(rows.filter((r) => r.date.startsWith(key))) })
    }
  } else {
    for (let d = period.from; d <= period.to; d = plusDays(d, 1)) {
      buckets.push({ label: period.kind === 'WEEK' ? o.weekdayLabel?.(weekday(d)) ?? String(weekday(d)) : String(Number(d.slice(8))), from: d, amount: sum(rows.filter((r) => r.date === d)) })
    }
  }

  return {
    period, currency, total, previousTotal: prev, incomplete, receipts, dailyAverage, forecast, buckets, categories,
    topByCount: [...topItems].sort((a, b) => b.count - a.count || b.amount - a.amount).slice(0, 10),
    topByAmount: [...topItems].sort((a, b) => b.amount - a.amount).slice(0, 10),
    shops: shops.slice(0, 10), accounts, cashVsCard, weekdays, weekHours, vat, biggest, subscriptionsMonthly,
    uncategorizedAmount: sum(rows.filter((r) => r.src.categoryId == null)),
  }
}
