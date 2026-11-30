import { describe, it, expect } from 'vitest'
import { parseMoney, formatMoney, cleanShop } from '../../src/lib/money'
import { toLatin, normalizeName } from '../../src/lib/serbian'

// The same cases as the Android MoneyTest / SerbianScriptTest.
describe('money', () => {
  it('parses like Android', () => {
    const cases: [string, number | null][] = [
      ['1234', 123400], ['1234.5', 123450], ['1234,56', 123456], ['.5', 50], ['1.', 100], ['1,234.56', 123456],
      ['1.234,56', 123456], ['1 234', 123400], ['1.234', 123400], ['1,234', 123400], ['1,234,567', 123456700],
      ['', null], ['abc', null], ['-5', null], ['1.2345', null], ['.', null],
    ]
    for (const [input, want] of cases) expect(parseMoney(input), input).toBe(want)
  })
  it('formats like Android', () => {
    expect(formatMoney(308000, 'RSD')).toBe('3,080 RSD')
    expect(formatMoney(307888, 'RSD')).toBe('3,078.88 RSD')
    expect(formatMoney(-50, 'EUR')).toBe('-0.50 EUR')
    expect(formatMoney(0)).toBe('0 RSD')
    expect(formatMoney(123450)).toBe('1,234.50 RSD')
    expect(formatMoney(5)).toBe('0.05 RSD')
    expect(formatMoney(-100000001)).toBe('-1,000,000.01 RSD')
    expect(cleanShop('272 Maxi')).toBe('Maxi')
    expect(cleanShop('105-IDEA')).toBe('IDEA')
  })
})

describe('serbian', () => {
  it('Cyrillic to Latin', () => {
    expect(toLatin('Спортска академија')).toBe('Sportska akademija')
    expect(toLatin('ЉУБЉАНА')).toBe('LJUBLJANA')
    expect(toLatin('Љубљана')).toBe('Ljubljana')
    expect(normalizeName('  ХЛЕБ   Бели ')).toBe('hleb beli')
  })
})
