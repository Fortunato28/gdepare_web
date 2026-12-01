// Reading a receipt photo's recognised text (Android: ReceiptTextParser): total, date, shop, currency and
// products. Same rules as on Android, tested on the same real OCR outputs.
// Note: JavaScript's \b only knows ASCII letters, so word boundaries around Cyrillic use B below.
import { toLatin } from './serbian'

export interface DraftItem { name: string; quantity: number; unitPrice: number; total: number }
export interface ReceiptDraft {
  total: number | null; currency: string | null; date: string | null; shop: string | null; items: DraftItem[]
  /** "HH:MM", when known (the AI reads it). */
  time?: string | null
  /** The tax office's receipt number, when the AI could read it. */
  invoiceNumber?: string | null
}

const W = '[\\p{L}\\p{N}_]'
/** A Unicode word boundary (Java's \b). */
const B = `(?:(?<!${W})(?=${W})|(?<=${W})(?!${W}))`
const re = (src: string, flags = 'iu') => new RegExp(src.replace(/\\b/g, B), flags)

const money = /(?<![\d.,])(\d{1,3}(?:[.\s ]\d{3})+[,.]\d{2}|\d+[,.]\d{2})(?!\d)/gu
const totalWords = re('(укупан\\s*износ|укупно|ukupan\\s*iznos|ukupno|за\\s*уплату|итого|итог|к\\s*оплате|сумма\\s*чека|grand\\s*total|total\\s*amount|amount\\s*due|nett?\\s*total|total|jumlah)')
const numericDate = re('\\b(\\d{1,2})[./-](\\d{1,2})[./-](\\d{4}|\\d{2})\\b', 'gu')
const isoDate = re('\\b(\\d{4})[-/.](\\d{2})[-/.](\\d{2})\\b', 'gu')
const monthDate = re('\\b(\\d{1,2})[ -]([A-Za-zА-Яа-я]{3})[a-zа-я]*[ -](\\d{2,4})\\b', 'gu')

const pad = (n: number) => String(n).padStart(2, '0')
function validDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1) return null
  const max = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return d > max ? null : `${y}-${pad(m)}-${pad(d)}`
}

/** OCR misreads inside amounts: "3.B50,00" -> "3.850,00", "3. 850,00" -> "3.850,00", "641, 67" -> "641,67". */
export function repairNumbers(text: string): string {
  const candidate = /(?<![\p{L}\d])[\dBOoSIl|]{1,3}(?:\s?[.,]\s?[\dBOoSIl|]{3})*\s?[.,]\s?[\dBOoSIl|]{2}(?![\p{L}\d])/gu
  return text.replace(candidate, (v) => {
    if ((v.match(/\d/g) ?? []).length < 3) return v
    return v.replace(/\s*([.,])\s*/g, '$1').replace(/[BOoSIl|]/g, (c) => ({ B: '8', O: '0', o: '0', S: '5', I: '1', l: '1', '|': '1' } as Record<string, string>)[c])
  })
}

export function amount(raw: string): number | null {
  const s = raw.replace(/[  ]/g, '')
  let norm: string
  if (/^\d{1,3}(\.\d{3})+,\d{2}$/.test(s)) norm = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(,\d{3})+\.\d{2}$/.test(s)) norm = s.replace(/,/g, '')
  else norm = s.replace(',', '.')
  const m = /^(\d+)(?:\.(\d+))?$/.exec(norm)
  if (!m) return null
  // Like BigDecimal.movePointRight(2).toLong(): further digits are cut off.
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0').slice(0, 2))
}

const amountsIn = (line: string) => [...line.matchAll(money)].map((m) => amount(m[1])).filter((v): v is number => v != null && v > 0)

const notTheTotal = re('(sub\\s*-?\\s*total|excl|exclud|без\\s*ндс|qty|quantity|items|кол\\.|кол-во|cash|change|tendered|сдача|наличн|получено|оплачено\\s*наличн|rounding\\s*adj|округлен)')
const taxOnly = re('(порез|пдв|pdv|ндс|стопа|tax|gst|vat|sst)')
const inclusive = re('(incl|inclusive|с\\s*ндс|са\\s*пдв)')
const isTotalLine = (l: string) => totalWords.test(l) && !notTheTotal.test(l) && (!taxOnly.test(l) || inclusive.test(l))
const lines = (s: string) => s.split(/\r?\n/)

/** Per OCR pass the last total line; passes are compared, and a total matching the amount paid wins. */
export function total(passes: string[] | string): number | null {
  const ps = typeof passes === 'string' ? [passes] : passes
  const allLines = ps.flatMap(lines)
  const counts = new Map<number, number>()
  for (const l of allLines) if (!taxOnly.test(l)) for (const a of amountsIn(l)) counts.set(a, (counts.get(a) ?? 0) + 1)
  const perPass: number[] = []
  for (const p of ps) {
    const ls = lines(p)
    let last: number | null = null
    ls.forEach((l, i) => {
      if (!isTotalLine(l)) return
      const here = amountsIn(l)
      const v = here.length ? Math.max(...here) : (() => { const n = ls[i + 1] ? amountsIn(ls[i + 1]) : []; return n.length ? Math.max(...n) : null })()
      if (v != null) last = v
    })
    if (last != null) perPass.push(last)
  }
  const paid = perPass.find((v) => (counts.get(v) ?? 0) >= 2)
  if (paid != null) return paid
  const votes = new Map<number, number>()
  for (const v of perPass) votes.set(v, (votes.get(v) ?? 0) + 1)
  let best: [number, number] | null = null
  for (const e of votes) if (!best || e[1] > best[1]) best = e
  if (best && best[1] >= 2) return best[0]
  if (perPass.length) return perPass[0]
  const repeated = [...counts].filter(([, c]) => c >= 2).map(([v]) => v)
  if (repeated.length) return Math.max(...repeated)
  const any = allLines.flatMap(amountsIn)
  return any.length ? Math.max(...any) : null
}

const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const RU_MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
function monthOf(s: string): number | null {
  const t = s.toLowerCase()
  let i = EN_MONTHS.indexOf(t)
  if (i >= 0) return i + 1
  i = RU_MONTHS.indexOf(t)
  if (i >= 0) return i + 1
  if (t === 'мая') return 5
  return t === 'hov' || t === 'mov' ? 11 : null
}

/** The most frequent believable date (not in the future, not older than 15 years). */
export function date(text: string, today: string): string | null {
  const c: string[] = []
  for (const m of text.matchAll(numericDate)) { const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]); const d = validDate(y, Number(m[2]), Number(m[1])); if (d) c.push(d) }
  for (const m of text.matchAll(isoDate)) { const d = validDate(Number(m[1]), Number(m[2]), Number(m[3])); if (d) c.push(d) }
  for (const m of text.matchAll(monthDate)) {
    const mo = monthOf(m[2]); if (!mo) continue
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
    const d = validDate(y, mo, Number(m[1])); if (d) c.push(d)
  }
  const oldest = `${Number(today.slice(0, 4)) - 15}${today.slice(4)}`
  const counts = new Map<string, number>()
  for (const d of c) if (d <= today && d > oldest) counts.set(d, (counts.get(d) ?? 0) + 1)
  let best: [string, number] | null = null
  for (const e of counts) if (!best || e[1] > best[1]) best = e
  return best?.[0] ?? null
}

const serbianWords = [re('ПДВ|\\bPDV\\b'), re('ПФР|\\bPFR\\b'), re('фискал|fiskal'), re('рачун|račun'), re('продаја|prodaja'), re('касир|kasir'),
  re('износ|iznos'), re('артикл|artikl'), re('есир|esir'), /[јЈ]/u, re('београд|beograd|нови\\s*сад|novi\\s*sad')]
/** How many different Serbian receipt markers the text has. */
export const serbianMarkers = (text: string) => serbianWords.filter((r) => r.test(text)).length

export function currency(text: string): string | null {
  if (re('\\bRSD\\b|дин\\.?|динар').test(text)) return 'RSD'
  if (re('\\bRUB\\b|руб|₽').test(text)) return 'RUB'
  if (re('\\bTHB\\b|฿|บาท').test(text)) return 'THB'
  if (re('\\bEUR\\b|€').test(text)) return 'EUR'
  if (re('\\bUSD\\b|\\$\\s?\\d+[.,]\\d{2}|\\d+[.,]\\d{2}\\s?\\$').test(text)) return 'USD'
  if (serbianMarkers(text) >= 2) return 'RSD'
  if (re('\\bRM\\s\\d+[.,]\\d{2}|SDN\\.?\\s*BHD').test(text)) return 'MYR'
  if (re('ндс|кассир|итого|чек').test(text)) return 'RUB'
  return null
}

const companyForm = re('(\\bd\\.?\\s?o\\.?\\s?o\\.?\\b|\\bдоо\\b|\\bооо\\b|\\bоао\\b|\\bзао\\b|\\bпао\\b|\\bао\\b|\\bип\\b|\\bsdn\\.?\\s*bhd|\\bltd\\b|\\blimited\\b|\\binc\\b|\\bllc\\b|\\bgmbh\\b|\\bpr\\b|\\bstr\\b|\\bшр\\b)')
const genericStore = re('^(ogranak|огранак|останак|filijala|филијала|prodavnica|продавница|poslovnica|пословница|objekat|објекат|pj\\b|радња|radnja)')
const notAName = re('(беог|beog|bhog|beor|нови\\s|novi\\s|булевар|bulevar|bynebap|ulica|улица|касир|kasir|kacup|фискал|fiskal|dhck|рачун|racun|račun|pa4y|есир|esir|ecmp|ечхп|промет|promet|продаја|prodaja|артикл|artikl|назив|naziv)')
const letterCount = (s: string) => (s.match(/\p{L}/gu) ?? []).length

/** Does this look like real words (not OCR garbage like "DHCKAIHM PA4YH")? */
function plausibleName(s: string): boolean {
  const letters = letterCount(s)
  if (letters < 4 || notAName.test(s)) return false
  if (s.split(/\s+/).some((w) => /\d/.test(w) && /\p{L}/u.test(w))) return false
  const vowels = [...s.toLowerCase()].filter((c) => 'aeiouyаеиоуяюёэы'.includes(c)).length
  return vowels * 10 >= letters * 2 && vowels * 10 <= letters * 7
}
const clean = (s: string) => s.replace(/^[ "„:|_\-=]+|[ "„:|_\-=]+$/g, '').trim() || null

export function shop(texts: string[], serbian = true): string | null {
  const ls = texts.flatMap((t) => lines(t).map((l) => l.trim()).filter(Boolean))
  if (!serbian) {
    for (const t of texts) {
      const hit = lines(t).map((l) => l.trim()).filter(Boolean).slice(0, 12).find((l) => companyForm.test(l) && letterCount(l) >= 4)
      if (hit) return clean(hit)
    }
    const first = texts[0] ? lines(texts[0]).map((l) => l.trim()).find((l) => letterCount(l) >= 4 && letterCount(l) * 2 > l.length && !re('receipt|invoice|tax|чек|кассов').test(l)) : undefined
    return first ? clean(first) : null
  }
  const location = /(?<!\d)\d{6,8}\s*-\s*([\p{L}\d][\p{L}\d .&'’-]{2,})/u
  for (const l of ls) { const m = location.exec(l); const n = m ? clean(m[1]) : null; if (n && plausibleName(n) && !genericStore.test(n)) return n }
  const dashName = /\s-\s?(\p{Lu}\p{Ll}+(?:\s\p{L}\p{Ll}+)*)\s*$/u
  for (const l of ls) { const m = dashName.exec(l); if (m && plausibleName(m[1])) return m[1] }
  const pib = /(?<!\d)\d{7,9}(?!\d)/
  for (let i = 0; i < ls.length; i++) {
    const m = pib.exec(ls[i]); if (!m) continue
    const after = clean(ls[i].slice(m.index + m[0].length))
    if (after && plausibleName(after)) return after
    const next = ls[i + 1] ? clean(ls[i + 1]) : null
    if (next && plausibleName(next) && !genericStore.test(next)) return next
  }
  const company = ls.slice(0, 40).find((l) => companyForm.test(l) && plausibleName(l))
  return company ? clean(company) : null
}

const priceLine = /^\D{0,6}(\d[\d.,]*[.,]\d{2})\s+([\dilI|]+(?:[.,]\d{1,3})?)\s+(\d[\d.,]*[.,]\d{2})\D{0,4}$/u
const twoAmountLine = /^\D{0,6}(\d[\d.,]*[.,]\d{2})\s+(\d[\d.,]*[.,]\d{2})\D{0,4}$/u
const itemsHeader = re('(назив|naziv|артикл|artikl)')

function cleanItemName(s: string): string | null {
  const v = s.replace(/\((Ђ|Е|Г|А|b|h|E|A|G|kom|ком)\)/gu, '').replace(/[|_~"“„]+/g, '').replace(/\s+/g, ' ')
    .replace(/^[ :.\-]+|[ :.\-]+$/g, '')
  return letterCount(v) >= 3 ? v : null
}

/** Serbian layout: after the "Назив Цена Кол. Укупно" header each product is its name, then "price qty total". */
export function items(texts: string[]): DraftItem[] {
  let best: DraftItem[] = []
  for (const t of texts) {
    const ls = lines(t).map((l) => l.trim()).filter(Boolean)
    let start = ls.findIndex((l) => itemsHeader.test(l))
    if (start < 0) continue
    while (start + 1 < ls.length && itemsHeader.test(ls[start + 1])) start++
    const found: DraftItem[] = []
    let name = ''
    for (const l of ls.slice(start + 1)) {
      if (totalWords.test(l) && !itemsHeader.test(l)) break
      const m = priceLine.exec(l)
      const m2 = m ? null : twoAmountLine.exec(l)
      if (m || m2) {
        const unit = amount((m ?? m2)![1])
        let qty: number | null = 1000
        if (m) {
          const q = /^(\d+)(?:\.(\d{1,3}))?$/.exec(m[2].replace(/[ilI|]/g, '1').replace(',', '.'))
          qty = q ? Number(q[1]) * 1000 + Number((q[2] ?? '').padEnd(3, '0')) : null
        }
        const sum = amount(m ? m[3] : m2![2])
        const n = cleanItemName(name)
        if (unit != null && qty != null && sum != null && n != null) found.push({ name: n, quantity: qty, unitPrice: unit, total: sum })
        name = ''
      } else if (letterCount(l) >= 3) name += l + ' '
    }
    if (found.length > best.length) best = found
  }
  return best
}

export function parseReceiptText(texts: string[], today: string): ReceiptDraft {
  const fixed = texts.map(repairNumbers)
  const all = fixed.join('\n')
  const s = shop(fixed, serbianMarkers(all) >= 2)
  return { total: total(fixed), currency: currency(all), date: date(all, today), shop: s ? toLatin(s) : null, items: items(fixed) }
}

/** The phone's own reading is trusted when it found the products and they add up to the total (Android: goodEnough). */
export function goodEnough(d: ReceiptDraft): boolean {
  if (d.total == null || d.date == null || !d.items.length) return false
  return Math.abs(d.items.reduce((s, i) => s + i.total, 0) - d.total) <= d.total / 100
}
