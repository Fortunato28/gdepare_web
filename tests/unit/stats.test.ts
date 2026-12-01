// The same cases as the Android StatsCalculatorTest.
import { expect, test } from 'vitest'
import { computeStats, periodOf, previousPeriod, type StatItemRow, type CategoryInfo, type Period } from '../../src/lib/stats'
import { Converter } from '../../src/lib/rates'
import { toEpoch } from '../../src/lib/time'
import { plusDays } from '../../src/lib/recurring'

const rates = new Map<string, Map<string, string>>()
for (let i = 0; i <= 90; i++) rates.set(plusDays('2026-10-01', i), new Map([['EUR', '1'], ['RSD', '100']]))
const conv = new Converter(rates)
const cats: CategoryInfo[] = [
  { id: 1, name: 'Groceries', icon: '🛒', color: null, parentId: null },
  { id: 2, name: 'Fish', icon: '🐟', color: null, parentId: 1 },
  { id: 3, name: 'Fuel', icon: '⛽', color: null, parentId: null },
]
let next = 1
function item(day: number, amount: number, cat: number | null, o: { name?: string; currency?: string; store?: string; unit?: number; vat?: number; month?: number; type?: string; payment?: string } = {}): StatItemRow {
  const name = o.name ?? 'x'
  return {
    receiptId: next++, at: toEpoch(2026, o.month ?? 11, day, 12), name, normalizedName: name.toLowerCase(), quantity: 1000, unitPrice: o.unit ?? amount,
    totalAmount: amount, vatRateBp: o.vat ?? null, categoryId: cat, currency: o.currency ?? 'RSD', type: o.type ?? 'SALE', source: 'CAMERA',
    storeName: o.store ?? null, merchantName: null, note: null, accountId: null, paymentMethod: o.payment ?? null,
  }
}
const nov = periodOf('MONTH', '2026-11-01')
const run = (items: StatItemRow[], p: Period, currency: string, extra: object = {}) =>
  computeStats({ items, period: p, currency, converter: conv, categories: cats, accounts: [], recurring: [], today: '2026-11-30', ...extra })

test('totals, categories, drill-down and comparison', () => {
  const rows = [
    item(2, 10_000, 2, { name: 'Losos', store: '272 Maxi', vat: 2000, payment: 'CARD' }),
    item(3, 20_000, 1, { name: 'Hleb', store: '272 Maxi', payment: 'CARD' }),
    item(5, 500, 3, { name: 'Fuel', currency: 'EUR', payment: 'CASH' }),
    item(10, 5_000, null, { name: 'Unknown' }),
    item(15, 30_000, 1, { name: 'Old', month: 10 }),
    item(6, 1_000, 1, { name: 'Return', type: 'REFUND' }),
  ]
  const s = run(rows, nov, 'EUR')
  expect(s.total).toBe(100 + 200 + 500 + 50 - 10)
  expect(s.previousTotal).toBe(300)
  expect(s.receipts).toBe(5)
  const groceries = s.categories.find((c) => c.key === 1)!
  expect(groceries.amount).toBe(290)
  expect(groceries.hasChildren).toBe(true)
  expect(s.uncategorizedAmount).toBe(50)
  expect(run(rows, nov, 'EUR', { drillCategory: 1 }).categories.map((c) => c.amount)).toEqual([190, 100])
  expect(s.shops).toHaveLength(1)
  expect(s.shops[0].name).toBe('Maxi')
  expect(s.shops[0].visits).toBe(2)
  expect(s.vat).toBe(16)
  expect(s.buckets).toHaveLength(30)
  expect(s.weekHours[0][12]).toBe(100)
  expect(s.weekHours.flat().reduce((a, b) => a + b, 0)).toBe(s.total)
  expect(new Set(s.cashVsCard.map(([k]) => k))).toEqual(new Set(['CASH', 'CARD', 'OTHER']))
})

test('price change, forecast and subscriptions', () => {
  const rows = [item(1, 10_000, 1, { name: 'Milk', unit: 10_000 }), item(20, 11_000, 1, { name: 'Milk', unit: 11_000 })]
  const s = run(rows, nov, 'RSD', {
    today: '2026-11-15',
    recurring: [
      { amount: 1_200_00, currency: 'RSD', frequency: 'MONTHLY', interval: 1, paused: 0 },
      { amount: 12_000_00, currency: 'RSD', frequency: 'YEARLY', interval: 1, paused: 0 },
      { amount: 999_00, currency: 'RSD', frequency: 'MONTHLY', interval: 1, paused: 1 },
    ],
  })
  expect(s.topByCount).toHaveLength(1)
  expect(s.topByCount[0].count).toBe(2)
  expect(s.topByCount[0].priceChangePct).toBe(10)
  expect(s.forecast).toBe(42_000)
  expect(s.subscriptionsMonthly).toBe(2_200_00)
  expect(run(rows, periodOf('MONTH', '2026-10-01'), 'RSD', { today: '2026-11-15' }).forecast).toBeNull()
})

test('periods', () => {
  const w = periodOf('WEEK', '2026-11-28')
  expect(w.from).toBe('2026-11-23')
  expect(w.to).toBe('2026-11-29')
  expect(previousPeriod(w).from).toBe('2026-11-16')
  expect(previousPeriod({ kind: 'CUSTOM', from: '2026-11-10', to: '2026-11-19' })).toEqual({ kind: 'CUSTOM', from: '2026-10-31', to: '2026-11-09' })
  expect(run([], periodOf('YEAR', '2026-11-01'), 'RSD').buckets).toHaveLength(12)
})
