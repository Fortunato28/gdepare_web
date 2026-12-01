// Recurring expenses (Android: Schedule, RecurringRepository, RecurringDao). On every due date an expense
// is added by itself — on the web when the app is opened (missed days are caught up, never twice).
import { all, one, run, write, lastId, scalar } from './db'
import { dayKey, toEpoch } from './time'

export type Frequency = 'MONTHLY' | 'WEEKLY' | 'YEARLY' | 'EVERY_N_DAYS'

export interface Recurring {
  id: number; name: string; amount: number; currency: string; categoryId: number; accountId: number | null
  frequency: Frequency; interval: number; startDate: string; endDate: string | null; paused: number
  lastCreatedDate: string | null; createdAt: number
}

// ---- Dates as "YYYY-MM-DD", like java.time.LocalDate ----
const parse = (d: string) => { const [y, m, day] = d.split('-').map(Number); return { y, m, d: day } }
const fmt = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

/** Months/years keep the day of the start, clamped to the month's length (31 Jan -> 28 Feb -> 31 Mar). */
export function plusMonths(date: string, n: number): string {
  const { y, m, d } = parse(date)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12), nm = (total % 12) + 1
  return fmt(ny, nm, Math.min(d, daysIn(ny, nm)))
}
export function plusDays(date: string, n: number): string {
  const { y, m, d } = parse(date)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return fmt(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

/** The k-th due date (k = 0 is the start). */
export function nth(start: string, f: Frequency, interval: number, k: number): string {
  const n = k * Math.max(1, interval)
  switch (f) {
    case 'MONTHLY': return plusMonths(start, n)
    case 'YEARLY': return plusMonths(start, 12 * n)
    case 'WEEKLY': return plusDays(start, 7 * n)
    default: return plusDays(start, n)
  }
}

/** Due dates after [after] (exclusive) up to [upTo] (inclusive), at most [limit]. */
export function due(start: string, f: Frequency, interval: number, after: string | null, upTo: string, end: string | null = null, limit = 120): string[] {
  const out: string[] = []
  for (let k = 0; out.length < limit && k <= 100_000; k++) {
    const d = nth(start, f, interval, k)
    if (d > upTo || (end != null && d > end)) break
    if (after == null || d > after) out.push(d)
  }
  return out
}

export function nextDate(r: Pick<Recurring, 'startDate' | 'frequency' | 'interval' | 'lastCreatedDate' | 'endDate'>): string | null {
  for (let k = 0; k < 100_000; k++) {
    const d = nth(r.startDate, r.frequency, r.interval, k)
    if (r.endDate != null && d > r.endDate) return null
    if (r.lastCreatedDate == null || d > r.lastCreatedDate) return d
  }
  return null
}

// ---- Storage ----

export function recurringList(): Recurring[] {
  return all<Recurring>('SELECT * FROM recurring_expenses ORDER BY paused, name')
}
export function recurringById(id: number): Recurring | null {
  return one<Recurring>('SELECT * FROM recurring_expenses WHERE id = ?', [id])
}

export type RecurringInput = Omit<Recurring, 'id' | 'createdAt'> & { id?: number }

export function saveRecurring(r: RecurringInput): number {
  const id = write(() => {
    if (r.id) {
      run(`UPDATE recurring_expenses SET name = ?, amount = ?, currency = ?, categoryId = ?, accountId = ?, frequency = ?, interval = ?,
        startDate = ?, endDate = ?, paused = ?, lastCreatedDate = ? WHERE id = ?`,
      [r.name, r.amount, r.currency, r.categoryId, r.accountId, r.frequency, r.interval, r.startDate, r.endDate, r.paused, r.lastCreatedDate, r.id])
      return r.id
    }
    run(`INSERT INTO recurring_expenses (name, amount, currency, categoryId, accountId, frequency, interval, startDate, endDate, paused, lastCreatedDate, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [r.name, r.amount, r.currency, r.categoryId, r.accountId, r.frequency, r.interval, r.startDate, r.endDate, r.paused, r.lastCreatedDate, Date.now()])
    return lastId()
  })
  createDue()
  return id
}

/** Expenses already added stay (they keep their recurringId as a plain number). */
export function deleteRecurring(id: number): void {
  write(() => run('DELETE FROM recurring_expenses WHERE id = ?', [id]))
}

/** Pre-filled from a receipt: this receipt is the first payment and is linked, not created again. */
export function recurringFromReceipt(receiptId: number): RecurringInput | null {
  const r = one<{ note: string | null; totalAmount: number | null; currency: string; issuedAt: number | null; createdAt: number; accountId: number | null }>(
    'SELECT note, totalAmount, currency, issuedAt, createdAt, accountId FROM receipts WHERE id = ?', [receiptId])
  if (!r || r.totalAmount == null) return null
  const store = scalar('SELECT s.name FROM receipts r JOIN stores s ON s.id = r.storeId WHERE r.id = ?', [receiptId])
  const top = scalar('SELECT categoryId FROM items WHERE receiptId = ? AND categoryId IS NOT NULL GROUP BY categoryId ORDER BY SUM(totalAmount) DESC LIMIT 1', [receiptId])
    ?? scalar("SELECT id FROM categories WHERE stableKey = 'subscriptions' LIMIT 1")
  const date = dayKey(r.issuedAt ?? r.createdAt)
  return {
    name: r.note ?? (store == null ? '' : String(store)), amount: r.totalAmount, currency: r.currency, categoryId: Number(top ?? 0),
    accountId: r.accountId, frequency: 'MONTHLY', interval: 1, startDate: date, endDate: null, paused: 0, lastCreatedDate: date,
  }
}

export function linkReceipt(receiptId: number, recurringId: number): void {
  write(() => run('UPDATE receipts SET recurringId = ? WHERE id = ?', [recurringId, receiptId]))
}

/** Adds every expense that is due (today or missed days), each exactly once, at noon of its date. */
export function createDue(today = dayKey(Date.now())): number {
  let created = 0
  for (const r of all<Recurring>('SELECT * FROM recurring_expenses WHERE paused = 0')) {
    const dates = due(r.startDate, r.frequency, r.interval, r.lastCreatedDate, today, r.endDate)
    if (!dates.length) continue
    write(() => {
      for (const d of dates) {
        const fresh = recurringById(r.id)
        if (!fresh || (fresh.lastCreatedDate != null && fresh.lastCreatedDate >= d)) continue
        const { y, m, d: day } = parse(d)
        const at = toEpoch(y, m, day, 12)
        const account = r.accountId ?? scalar('SELECT id FROM accounts WHERE isDefault = 1 AND archived = 0 LIMIT 1')
        run(`INSERT INTO receipts (source, type, status, issuedAt, totalAmount, currency, note, createdAt, accountId, recurringId)
          VALUES ('RECURRING', 'SALE', 'MANUAL', ?, ?, ?, ?, ?, ?, ?)`, [at, r.amount, r.currency, r.name, Date.now(), account, r.id])
        const rid = lastId()
        const name = r.name || String(scalar('SELECT name FROM categories WHERE id = ?', [r.categoryId]) ?? '')
        run(`INSERT INTO items (receiptId, position, name, quantity, unitPrice, totalAmount, categoryId, categorySource)
          VALUES (?, 0, ?, 1000, ?, ?, ?, 'MANUAL')`, [rid, name, r.amount, r.amount, r.categoryId])
        run('UPDATE recurring_expenses SET lastCreatedDate = ? WHERE id = ?', [d, r.id])
        created++
      }
    })
  }
  return created
}
