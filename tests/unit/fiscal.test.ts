// The same cases as the Android FiscalReceiptParserTest and FiscalQrTest.
import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseReceipt, journalItems, taxRates, splitLocation, fiscalUrl, decimalUnits, FiscalParseError } from '../../src/lib/fiscal'

describe('fiscal receipt parser', () => {
  test('parses the Maxi receipt', () => {
    const r = parseReceipt(readFileSync('tests/fixtures/maxi_sample.json', 'utf8'))
    expect(r.pfrNumber).toBe('DEMO0001-DEMO0001-95940')
    expect(r.issuedAt).toBe(Date.parse('2026-11-28T15:01:43Z'))
    expect(r.totalAmount).toBe(307888)
    expect(r.isRefund).toBe(false)
    expect(r.invoiceType).toBe(0)
    expect(r.isValid).toBe(true)
    expect(r.merchantPib).toBe('103482850')
    expect(r.merchantName).toBe('DELHAIZE SERBIA DOO BEOGRAD')
    expect(r.locationCode).toBe('1238717')
    expect(r.storeName).toBe('272 Maxi')
    expect(r.address).toBe('БУЛЕВАР МИХАЈЛА ПУПИНА 6А, БЕОГРАД (НОВИ БЕОГРАД)')
    expect(r.paymentMethod).toBe('CARD')
    expect(r.items).toHaveLength(8)
    expect(r.items.reduce((s, i) => s + i.totalAmount, 0)).toBe(r.totalAmount)
    expect(r.items[0]).toEqual({
      name: 'Dimljeni losos slajs 100g/KOM', quantity: 2000, unitPrice: 43999, totalAmount: 87998,
      gtin: '8600197193183', vatLabel: 'Ђ', vatRateBp: 2000,
    })
    expect(r.items[1].vatLabel).toBe('Е')
    expect(r.items[1].vatRateBp).toBe(1000)
    const tuna = r.items.find((i) => i.name.startsWith('Tunj'))!
    expect(tuna.quantity).toBe(3000)
    expect(tuna.totalAmount).toBe(50997)
  })

  test('journal: wrapped names and labels', () => {
    const journal = [
      'Назив   Цена         Кол.         Укупно',
      'Very long product name that does not fit',
      'on one line (Ђ)',
      '       100,00          1          100,00',
      'Short (Е)',
      '     1.200,50      0,250          300,13',
      '----------------------------------------',
      'Ознака       Име      Стопа        Порез',
      'Е           П-ПДВ   10,00%         27,28',
      'Ђ           О-ПДВ   20,00%         16,67',
    ].join('\n')
    const items = journalItems(journal)
    expect(items.map((i) => i.label)).toEqual(['Ђ', 'Е'])
    expect(Object.fromEntries(taxRates(journal))).toEqual({ 'Е': 1000, 'Ђ': 2000 })
  })

  test('splits the location', () => {
    expect(splitLocation('1238717-272 Maxi')).toEqual(['1238717', '272 Maxi'])
    expect(splitLocation('1198999-Sportska akademija')).toEqual(['1198999', 'Sportska akademija'])
    expect(splitLocation('Kiosk')).toEqual([null, 'Kiosk'])
  })

  test('rejects HTML', () => {
    expect(() => parseReceipt('<html><body>Проверa рачуна</body></html>')).toThrow(FiscalParseError)
  })

  test('refund, no journal', () => {
    const r = parseReceipt(`{"invoiceRequest":{"taxId":"1","businessName":"B","locationName":"X","invoiceType":0,"transactionType":1,
      "payments":[{"paymentType":1,"amount":10.5}],
      "items":[{"name":"A","quantity":1.5,"unitPrice":7.0,"totalPrice":10.5,"gtin":null}]},
     "invoiceResult":{"totalAmount":10.5,"invoiceNumber":"N-1","sdcTime":"2026-01-01T10:00:00.123Z"},
     "journal":null,"isValid":true}`)
    expect(r.isRefund).toBe(true)
    expect(r.paymentMethod).toBe('CASH')
    expect(r.totalAmount).toBe(1050)
    expect(r.items[0].quantity).toBe(1500)
    expect(r.items[0].vatLabel).toBeNull()
    expect(r.items[0].gtin).toBeNull()
    expect(r.locationCode).toBeNull()
  })

  test('decimals are exact, rounded half up', () => {
    expect(decimalUnits('3078.88', 2)).toBe(307888)
    expect(decimalUnits('0.1', 2)).toBe(10)
    expect(decimalUnits('1.005', 2)).toBe(101)
    expect(decimalUnits('-2.5', 0)).toBe(-3)
    expect(decimalUnits('1E+2', 2)).toBe(10000)
    expect(decimalUnits('0', 3)).toBe(0)
  })
})

describe('fiscal QR', () => {
  const url = 'https://suf.purs.gov.rs/v/?vl=A0RFTU8wMDAx'
  test('accepts the tax office link', () => {
    expect(fiscalUrl(url)).toBe(url)
    expect(fiscalUrl(`  ${url}\n`)).toBe(url)
  })
  test('rejects anything else', () => {
    expect(fiscalUrl(null)).toBeNull()
    expect(fiscalUrl('hello')).toBeNull()
    expect(fiscalUrl('https://example.com/v/?vl=abc')).toBeNull()
    expect(fiscalUrl('https://suf.purs.gov.rs/')).toBeNull()
    expect(fiscalUrl('https://suf.purs.gov.rs.evil.com/v/?vl=abc')).toBeNull()
  })
})
