// The same cases as the Android AiReceiptReadingTest and SameReceiptTest.
import { expect, test, vi } from 'vitest'

vi.mock('tesseract.js', () => ({ createWorker: vi.fn(), PSM: { AUTO: '3' } }))
const { parseReading, pauseAfter, AiError } = await import('../../src/lib/ai')
const { isSame } = await import('../../src/lib/photoReading')
const { goodEnough } = await import('../../src/lib/receiptText')
const { toEpoch } = await import('../../src/lib/time')

test('the AI answer becomes a draft, amounts exact', () => {
  const r = parseReading(`{"shop":"Kadinjača","company":"DELHAIZE SERBIA DOO BEOGRAD","date":"2026-11-27","time":"15:39",
    "total":"174.99","currency":"RSD","items":[{"name":"Slane perece Elephant 300g/KOM","quantity":"1","unitPrice":"174.99","total":"174.99"}]}`)!
  expect(r.draft.total).toBe(17499)
  expect(r.draft.currency).toBe('RSD')
  expect(r.draft.date).toBe('2026-11-27')
  expect(r.draft.time).toBe('15:39')
  expect(r.draft.shop).toBe('Kadinjača')
  expect(r.draft.items).toHaveLength(1)
  expect(r.draft.items[0].quantity).toBe(1000)
  expect(r.draft.items[0].total).toBe(17499)
  expect(r.company).toBe('DELHAIZE SERBIA DOO BEOGRAD')
})

test('bad or partial answers', () => {
  expect(parseReading('{"shop":"X","total":null}')).toBeNull()
  expect(parseReading('not json')).toBeNull()
  const d = parseReading('{"total":1234.5,"date":"27.11.2026","currency":"dinars","items":[{"name":"A","total":"2,50","quantity":"0.5"}]}')!.draft
  expect(d.total).toBe(123450)
  expect(d.date).toBeNull()
  expect(d.currency).toBeNull()
  expect(d.items[0].quantity).toBe(500)
  expect(d.items[0].unitPrice).toBe(500)
})

test('AI pause after errors', () => {
  expect(pauseAfter(new AiError('HTTP 429: Please retry in 15h4m49.6s', 429))).toBe(15 * 3_600_000 + 4 * 60_000 + 49_600)
  expect(pauseAfter(new AiError('HTTP 429: busy', 429))).toBe(3_600_000)
  expect(pauseAfter(new Error('timeout'))).toBe(15 * 60_000)
})

const at = (h: number, m: number) => toEpoch(2026, 11, 27, h, m)
const draft = (shop: string | null, time: string | null = null) => ({ total: 17499, currency: 'RSD', date: '2026-11-27', shop, items: [], time })
const cand = (note: string | null, h = 12, m = 0, status = 'RECOGNIZED') => ({ status, issuedAt: at(h, m), note })

test('the same receipt photographed again', () => {
  expect(isSame(cand('Kadinjača'), draft('KADINJAČA'), null, null)).toBe(true)
  expect(isSame(cand('Maxi'), draft('Kadinjača'), null, null)).toBe(false)
  expect(isSame(cand(null), draft(null), null, null)).toBe(false)
  expect(isSame(cand('x'), draft('y'), 'WKBMSWKC-WKBMSWKC-138277', 'wkbmswkc wkbmswkc 138277')).toBe(true)
  expect(isSame(cand('Kadinjača'), draft('Kadinjača'), 'AAAA-BBBB-1', 'AAAA-BBBB-2')).toBe(false)
  expect(isSame(cand('Kadinjača', 15, 39), draft('Kadinjača', '15:40'), null, null)).toBe(true)
  expect(isSame(cand('Kadinjača', 9, 0), draft('Kadinjača', '10:00'), null, null)).toBe(false)
  expect(isSame(cand('Kadinjača', 12, 0, 'FETCHED'), draft('Kadinjača'), null, null)).toBe(false)
})

test('the phone reading is enough only with products adding up', () => {
  expect(goodEnough(draft('Kadinjača'))).toBe(false)
  expect(goodEnough({ ...draft('x'), items: [{ name: 'Perece', quantity: 1000, unitPrice: 17499, total: 17499 }] })).toBe(true)
  expect(goodEnough({ ...draft('x'), items: [{ name: 'Perece', quantity: 1000, unitPrice: 5000, total: 5000 }] })).toBe(false)
  expect(goodEnough({ ...draft('x'), date: null, items: [{ name: 'Perece', quantity: 1000, unitPrice: 17499, total: 17499 }] })).toBe(false)
})
