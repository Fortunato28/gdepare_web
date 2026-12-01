// The same cases as the Android ReceiptTextParserTest (fixtures: real Tesseract output of receipt photos).
import { expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseReceiptText, amount, date, currency, total, repairNumbers } from '../../src/lib/receiptText'
import { cleanShop } from '../../src/lib/money'

const t = (n: string) => readFileSync(`tests/fixtures/ocr/${n}`, 'utf8')
const today = '2026-11-28'

test('gym receipt', () => {
  const d = parseReceiptText([t('gym_pass1.txt'), t('gym_pass2.txt')], today)
  expect(d.total).toBe(385000)
  expect(d.date).toBe('2026-11-28')
  expect(d.currency).toBe('RSD')
})

test('sport shop receipt', () => {
  const d = parseReceiptText([t('sport_pass1.txt'), t('sport_pass2.txt')], today)
  expect(d.total).toBe(219000)
  expect(d.date).toBe('2026-11-28')
})

test('Maxi receipt: date and shop', () => {
  const d = parseReceiptText([t('maxi_pass1.txt')], today)
  expect(d.date).toBe('2026-11-28')
  expect(cleanShop(d.shop)).toBe('Maxi')
})

test('amounts and dates', () => {
  expect(amount('3.850,00')).toBe(385000)
  expect(amount('3,850.00')).toBe(385000)
  expect(amount('2190,00')).toBe(219000)
  expect(date('ИТОГО 450.00\n05.03.2026 14:22', today)).toBe('2026-03-05')
  expect(date('02 ноя 2026', today)).toBe('2026-11-02')
  expect(currency('ИТОГ ≡ 450.00 руб')).toBe('RUB')
  expect(total('Milk 150.00\nBread 300.00\nTOTAL 450.00')).toBe(45000)
})

test('phone OCR of the gym and sport receipts', () => {
  expect(parseReceiptText([t('gym_phone.txt')], today).total).toBe(385000)
  const sport = parseReceiptText([t('sport_phone.txt')], today)
  expect(sport.total).toBe(219000)
  expect(sport.items).toHaveLength(1)
  expect(sport.items[0].name).toContain('Supreme Pure Creatine')
  expect(sport.items[0].total).toBe(219000)
})

test('repairs digits', () => {
  expect(repairNumbers('3.B50,00')).toBe('3.850,00')
  expect(repairNumbers('3. 850,00')).toBe('3.850,00')
  expect(repairNumbers('641, 67')).toBe('641,67')
  expect(repairNumbers('BEOGRAD 2026')).toBe('BEOGRAD 2026')
})

test('phone OCR with a Latin pass', () => {
  const passes = (n: string) => t(n).split('\n\n----\n\n')
  const gym = parseReceiptText(passes('gym_phone3.txt'), today)
  expect(gym.total).toBe(385000)
  expect(gym.currency).toBe('RSD')
  expect(gym.shop).toBe('Sportska akademija')
  const sport = parseReceiptText(passes('sport_phone3.txt'), today)
  expect(sport.total).toBe(219000)
  expect(sport.currency).toBe('RSD')
  expect(sport.shop == null || !sport.shop.includes('BHOG')).toBe(true)
  expect(sport.items[0].name).toContain('Creatine')
})
