// Money is an integer number of hundredths ("para"), exactly as in the Android app. Never floats.

/** "1234", "1234.5", "1234,50", "1,234.56", "1.234,56", "1 234" -> hundredths; null if invalid. */
export function parseMoney(input: string): number | null {
  const s = input.trim().replace(/[  ]/g, '')
  if (!s || !/^[\d.,]+$/.test(s)) return null
  const lastDot = s.lastIndexOf('.')
  const lastComma = s.lastIndexOf(',')
  let sep: string | null = null
  if (lastDot >= 0 && lastComma >= 0) sep = lastDot > lastComma ? '.' : ','
  else if (lastDot >= 0 || lastComma >= 0) {
    const c = lastDot >= 0 ? '.' : ','
    const count = s.split(c).length - 1
    const after = s.length - s.lastIndexOf(c) - 1
    if (count === 1 && after !== 3) sep = c
  }
  let intPart: string, frac: string
  if (sep) {
    const i = s.lastIndexOf(sep)
    intPart = s.slice(0, i).replace(/\D/g, '')
    frac = s.slice(i + 1)
    if (!/^\d*$/.test(frac) || frac.length > 2) return null
  } else {
    intPart = s.replace(/\D/g, '')
    frac = ''
  }
  if (!intPart && !frac) return null
  if (intPart.length > 13) return null
  const units = intPart ? Number(intPart) : 0
  return units * 100 + Number((frac || '').padEnd(2, '0') || '0')
}

/** Plain text for an input field: whole amounts without decimals. */
export function moneyToInput(para: number): string {
  const units = Math.trunc(para / 100)
  const frac = Math.abs(para % 100)
  return frac === 0 ? String(units) : `${units}.${String(frac).padStart(2, '0')}`
}

/** "1,234.56 RSD"; whole amounts drop the decimals: "1,234 RSD". */
export function formatMoney(para: number, currency = 'RSD'): string {
  const sign = para < 0 ? '-' : ''
  const a = Math.abs(para)
  const units = Math.trunc(a / 100)
  const frac = a % 100
  const grouped = String(units).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${sign}${frac === 0 ? grouped : `${grouped}.${String(frac).padStart(2, '0')}`} ${currency}`
}

/** Quantity in thousandths. */
export function formatQuantity(t: number): string {
  const whole = Math.trunc(t / 1000)
  const frac = Math.abs(t % 1000)
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(3, '0').replace(/0+$/, '')}`
}

/** "272 Maxi" -> "Maxi". */
export function cleanShop(name: string | null | undefined): string | null {
  if (name == null) return null
  const c = name.replace(/^\s*\d+\s*[-–.]?\s*/, '').trim()
  return c || name.trim()
}
