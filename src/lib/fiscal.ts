// Serbian fiscal receipts: the QR link and the tax office's JSON answer.
// A port of the Android FiscalQr, FiscalReceiptParser and JournalParser: same output for the same input.

const HOST = 'suf.purs.gov.rs'

/** The link if [raw] is a fiscal receipt QR (a link to the tax office's check page), else null. */
export function fiscalUrl(raw: string | null | undefined): string | null {
  const s = raw?.trim()
  if (!s) return null
  let u: URL
  try { u = new URL(s) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  if (u.hostname.toLowerCase() !== HOST) return null
  if (!u.pathname.startsWith('/v')) return null
  if (!u.search || u.search === '?') return null
  return s
}

export interface ParsedItem {
  name: string
  /** Thousandths. */
  quantity: number
  /** Hundredths. */
  unitPrice: number
  totalAmount: number
  gtin: string | null
  vatLabel: string | null
  /** Basis points (20% = 2000). */
  vatRateBp: number | null
}

export interface ParsedReceipt {
  pfrNumber: string
  /** UTC epoch millis. */
  issuedAt: number
  totalAmount: number
  isRefund: boolean
  invoiceType: number
  merchantPib: string
  merchantName: string
  locationCode: string | null
  storeName: string
  address: string | null
  paymentMethod: string | null
  items: ParsedItem[]
  isValid: boolean
}

export class FiscalParseError extends Error {}

/** Same as Android's FiscalReceiptParser.VERSION: receipts parsed by another version can be parsed again. */
export const PARSER_VERSION = 1

// Numbers are kept as their JSON text (JSON.parse would turn 3078.88 into a float).
const NUMBER_KEYS = ['quantity', 'unitPrice', 'totalPrice', 'totalAmount', 'amount', 'paymentType', 'transactionType', 'invoiceType']
const numberAsText = new RegExp(`(?<!\\\\)"(${NUMBER_KEYS.join('|')})"\\s*:\\s*(-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)`, 'g')

/** Decimal text -> integer in 1/10^scale units, rounded half up (BigDecimal.setScale(HALF_UP)). */
export function decimalUnits(text: string, scale: number): number {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(text.trim())
  if (!m) throw new FiscalParseError(`Bad number: ${text}`)
  const neg = m[1] === '-'
  let digits = m[2] + (m[3] ?? '')
  let point = m[2].length + Number(m[4] ?? 0) + scale // position of the decimal point after shifting
  if (point < 0) { digits = '0'.repeat(-point) + digits; point = 0 }
  if (digits.length < point) digits = digits.padEnd(point, '0')
  const whole = BigInt(digits.slice(0, point) || '0')
  const roundUp = (digits[point] ?? '0') >= '5'
  const v = whole + (roundUp ? 1n : 0n)
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new FiscalParseError(`Number too big: ${text}`)
  const n = Number(v)
  return neg && n !== 0 ? -n : n
}

type Obj = Record<string, unknown>
const obj = (o: Obj, k: string): Obj => {
  const v = o[k]
  if (v == null || typeof v !== 'object' || Array.isArray(v)) throw new FiscalParseError(`Missing ${k}`)
  return v as Obj
}
const str = (o: Obj, k: string): string | null => {
  const v = o[k]
  return v == null || typeof v === 'object' ? null : String(v)
}
const int = (o: Obj, k: string): number | null => {
  const s = str(o, k)
  return s != null && /^-?\d+$/.test(s) ? Number(s) : null
}
const decimal = (o: Obj, k: string): string => {
  const s = str(o, k)
  if (s == null) throw new FiscalParseError(`Missing number ${k}`)
  return s
}

/** "1238717-272 Maxi" -> ["1238717", "272 Maxi"]. */
export function splitLocation(location: string): [string | null, string] {
  const m = /^(\d+)\s*-\s*([\s\S]*)$/.exec(location)
  return m ? [m[1], m[2].trim()] : [null, location]
}

function paymentName(type: number): string {
  return ['OTHER', 'CASH', 'CARD', 'CHECK', 'WIRE_TRANSFER', 'VOUCHER', 'MOBILE_MONEY'][type] ?? `TYPE_${type}`
}

// The printed receipt ("journal"): the only place with each item's VAT label and the rates.
// "       439,99          2          879,98"  (price, quantity, total; refunds may be negative)
const priceLine = /^\s*-?[\d.]+,\d{2}\s+-?[\d.,]+\s+-?[\d.]+,\d{2}\s*$/
const labelAtEnd = /\(([^()]+)\)\s*$/
// "Ђ           О-ПДВ   20,00%        437,32"
const taxLine = /^\s*(\S+)\s+\S+\s+(\d+(?:,\d+)?)%\s+-?[\d.]+,\d{2}\s*$/

export function journalItems(journal: string): { nameText: string; label: string | null }[] {
  const lines = journal.split(/\r?\n/)
  const start = lines.findIndex((l) => l.trimStart().startsWith('Назив'))
  if (start < 0) return []
  const out: { nameText: string; label: string | null }[] = []
  let buf = ''
  for (const line of lines.slice(start + 1)) {
    const t = line.trimStart()
    if (t.startsWith('----') || t.startsWith('====')) break
    if (priceLine.test(line)) {
      const name = buf.trim()
      out.push({ nameText: name, label: labelAtEnd.exec(name)?.[1]?.trim() ?? null })
      buf = ''
    } else {
      buf += line.trimEnd() + ' ' // long names wrap over several lines
    }
  }
  return out
}

export function taxRates(journal: string): Map<string, number> {
  const m = new Map<string, number>()
  for (const line of journal.split(/\r?\n/)) {
    const r = taxLine.exec(line)
    if (r) m.set(r[1], decimalUnits(r[2].replace(',', '.'), 2))
  }
  return m
}

export function parseReceipt(body: string): ParsedReceipt {
  let root: Obj
  try {
    root = JSON.parse(body.replace(numberAsText, '"$1":"$2"')) as Obj
    if (root == null || typeof root !== 'object') throw new Error()
  } catch {
    throw new FiscalParseError('Response is not JSON')
  }
  const request = obj(root, 'invoiceRequest')
  const result = obj(root, 'invoiceResult')
  const journal = str(root, 'journal') ?? ''
  const jItems = journalItems(journal)
  const rates = taxRates(journal)
  const rawItems = request.items
  if (!Array.isArray(rawItems)) throw new FiscalParseError('Missing items')
  // Labels come from the journal; used only if the two item lists line up.
  const labelsMatch = jItems.length === rawItems.length
  const items = rawItems.map((el, i): ParsedItem => {
    const o = el as Obj
    const label = labelsMatch ? jItems[i].label : null
    const name = str(o, 'name')?.trim()
    if (name == null) throw new FiscalParseError(`Item ${i} has no name`)
    return {
      name,
      quantity: decimalUnits(decimal(o, 'quantity'), 3),
      unitPrice: decimalUnits(decimal(o, 'unitPrice'), 2),
      totalAmount: decimalUnits(decimal(o, 'totalPrice'), 2),
      gtin: str(o, 'gtin')?.trim() || null,
      vatLabel: label,
      vatRateBp: label != null ? rates.get(label) ?? null : null,
    }
  })
  const location = str(request, 'locationName')?.trim() ?? ''
  const [code, storeName] = splitLocation(location)
  const address = [str(request, 'address')?.trim(), str(request, 'city')?.trim()].filter((s) => s).join(', ') || null
  const payments = Array.isArray(request.payments) ? (request.payments as Obj[]) : []
  const paymentMethod = [...new Set(payments.map((p) => int(p, 'paymentType')).filter((v): v is number => v != null).map(paymentName))].join(',') || null
  const pfr = str(result, 'invoiceNumber')?.trim()
  if (!pfr) throw new FiscalParseError('No invoiceNumber')
  const sdc = str(result, 'sdcTime')
  if (!sdc) throw new FiscalParseError('No sdcTime')
  const issuedAt = Date.parse(sdc)
  if (Number.isNaN(issuedAt)) throw new FiscalParseError(`Bad sdcTime: ${sdc}`)
  const pib = str(request, 'taxId')?.trim()
  if (pib == null) throw new FiscalParseError('No taxId')
  return {
    pfrNumber: pfr,
    issuedAt,
    totalAmount: decimalUnits(decimal(result, 'totalAmount'), 2),
    isRefund: int(request, 'transactionType') === 1,
    invoiceType: int(request, 'invoiceType') ?? 0,
    merchantPib: pib,
    merchantName: str(request, 'businessName')?.trim() ?? '',
    locationCode: code,
    storeName: storeName || location,
    address,
    paymentMethod,
    items,
    isValid: root.isValid === true || root.isValid === 'true',
  }
}
