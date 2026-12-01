// The same cases as the Android RatesTest.
import { expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseRates, Converter } from '../../src/lib/rates'

test('parses the real rates file', () => {
  const r = parseRates(readFileSync('tests/fixtures/rates_eur_2026-11-20.json', 'utf8'))
  expect(r.date).toBe('2026-11-20')
  expect(r.perEur.get('RSD')).toBe('117.69401979')
  expect(r.perEur.get('EUR')).toBe('1')
  expect(r.perEur.size).toBeGreaterThan(300)
})

const conv = new Converter(new Map([
  ['2026-11-20', new Map([['EUR', '1'], ['RSD', '117.5'], ['USD', '1.1']])],
  ['2026-11-25', new Map([['EUR', '1'], ['RSD', '117.0']])],
]))

test('converts at the day rate', () => {
  expect(conv.convert(307888, 'RSD', 'EUR', '2026-11-20')).toBe(2620)
  expect(conv.convert(11750, 'RSD', 'USD', '2026-11-20')).toBe(110)
  expect(conv.convert(500, 'EUR', 'EUR', '2026-11-20')).toBe(500)
  expect(conv.convert(-307888, 'RSD', 'EUR', '2026-11-20')).toBe(-2620)
})

test('falls back to the nearest earlier, then later day', () => {
  expect(conv.rateDate('2026-11-27', 'RSD', 'EUR')).toBe('2026-11-25')
  expect(conv.rateDate('2026-11-22', 'RSD', 'EUR')).toBe('2026-11-20')
  expect(conv.rateDate('2026-11-27', 'RSD', 'USD')).toBe('2026-11-20')
  expect(conv.rateDate('2026-11-01', 'RSD', 'EUR')).toBe('2026-11-20')
})

test('missing rates give null', () => {
  expect(conv.convert(100, 'THB', 'EUR', '2026-11-20')).toBeNull()
  expect(conv.convert(100, 'RSD', 'EUR', '2025-01-01')).toBeNull()
  expect(new Converter(new Map()).convert(100, 'RSD', 'EUR', '2026-11-20')).toBeNull()
})
