// Reads and writes, mirroring the Android DAOs (same tables, same meaning of every column).
import { all, one, run, write, lastId, scalar } from './db'
import { normalizeName } from './serbian'

export interface Category {
  id: number; name: string; parentId: number | null; color: number | null; icon: string | null
  archived: number; position: number; stableKey: string | null
}
export interface Account { id: number; name: string; icon: string | null; color: number | null; currency: string; kind: string; isDefault: number; archived: number }
export interface Currency { code: string; position: number; isDefault: number; isMain: number; isShown: number }

export interface ListRow {
  id: number; source: string; type: string; status: string; totalAmount: number | null; currency: string
  occurredAt: number; note: string | null; storeName: string | null; merchantName: string | null
  categoryName: string | null; categoryColor: number | null; categoryIcon: string | null
  itemCount: number; photoCount: number; accountName: string | null; accountColor: number | null; accountIcon: string | null
  recurringId: number | null
}

const TOP = (col: string) => `(SELECT t.${col} FROM items i JOIN categories c ON c.id = i.categoryId
  JOIN categories t ON t.id = COALESCE(c.parentId, c.id)
  WHERE i.receiptId = r.id GROUP BY t.id ORDER BY SUM(i.totalAmount) DESC, MIN(i.position) LIMIT 1)`

const LIST = `SELECT r.id, r.source, r.type, r.status, r.totalAmount, r.currency,
  COALESCE(r.issuedAt, r.createdAt) AS occurredAt, r.note, s.name AS storeName, m.name AS merchantName,
  ${TOP('name')} AS categoryName, ${TOP('color')} AS categoryColor, ${TOP('icon')} AS categoryIcon,
  (SELECT COUNT(*) FROM items i WHERE i.receiptId = r.id) AS itemCount,
  (SELECT COUNT(*) FROM receipt_photos p WHERE p.receiptId = r.id) AS photoCount,
  a.name AS accountName, a.color AS accountColor, a.icon AS accountIcon, r.recurringId
  FROM receipts r LEFT JOIN stores s ON s.id = r.storeId LEFT JOIN merchants m ON m.id = s.merchantId
  LEFT JOIN accounts a ON a.id = r.accountId`

export function expensesBetween(from: number, to: number): ListRow[] {
  return all<ListRow>(`${LIST} WHERE r.deletedAt IS NULL AND COALESCE(r.issuedAt, r.createdAt) >= ? AND COALESCE(r.issuedAt, r.createdAt) < ?
    ORDER BY occurredAt DESC, r.id DESC`, [from, to])
}

export function trash(): ListRow[] {
  return all<ListRow>(`${LIST} WHERE r.deletedAt IS NOT NULL ORDER BY r.deletedAt DESC`)
}

export function earliestExpense(): number | null {
  const v = scalar('SELECT MIN(COALESCE(issuedAt, createdAt)) FROM receipts WHERE deletedAt IS NULL')
  return v == null ? null : Number(v)
}

/** Signed amount: refunds count negative. */
export function signed(r: { totalAmount: number | null; type: string }): number {
  return (r.totalAmount ?? 0) * (r.type === 'REFUND' ? -1 : 1)
}

export function categories(): Category[] {
  return all<Category>('SELECT * FROM categories WHERE archived = 0 ORDER BY position, id')
}

export function category(id: number): Category | null {
  return one<Category>('SELECT * FROM categories WHERE id = ?', [id])
}

/** How often each category was used: the most used first in pickers. */
export function categoryUsage(): Map<number, number> {
  const m = new Map<number, number>()
  for (const r of all<{ id: number; n: number }>(`SELECT COALESCE(c.parentId, c.id) AS id, COUNT(*) AS n FROM items i
      JOIN categories c ON c.id = i.categoryId GROUP BY 1`)) m.set(r.id, r.n)
  for (const r of all<{ id: number; n: number }>('SELECT categoryId AS id, COUNT(*) AS n FROM items WHERE categoryId IS NOT NULL GROUP BY 1'))
    if (!m.has(r.id) || (m.get(r.id) ?? 0) < r.n) m.set(r.id, Math.max(m.get(r.id) ?? 0, r.n))
  return m
}

export function accounts(): Account[] {
  return all<Account>('SELECT * FROM accounts WHERE archived = 0 ORDER BY position, id')
}

export function defaultAccountId(): number | null {
  const v = scalar('SELECT id FROM accounts WHERE isDefault = 1 AND archived = 0 ORDER BY id LIMIT 1')
  return v == null ? null : Number(v)
}

export function currencies(): Currency[] {
  return all<Currency>('SELECT * FROM currencies ORDER BY position, code')
}

export function mainCurrency(): string {
  return String(scalar('SELECT code FROM currencies WHERE isMain = 1 LIMIT 1') ?? 'RSD')
}

export function defaultCurrency(): string {
  return String(scalar('SELECT code FROM currencies WHERE isDefault = 1 LIMIT 1') ?? 'RSD')
}

export interface Receipt {
  id: number; source: string; type: string; status: string; pfrNumber: string | null; issuedAt: number | null
  totalAmount: number | null; currency: string; paymentMethod: string | null; storeId: number | null; note: string | null
  createdAt: number; deletedAt: number | null; accountId: number | null; recurringId: number | null
}
export interface Item {
  id: number; receiptId: number; position: number; name: string; normalizedName: string | null; quantity: number
  unitPrice: number; totalAmount: number; categoryId: number | null; categorySource: string | null
  categoryName: string | null; categoryIcon: string | null; parentName: string | null
}

export function receipt(id: number): Receipt | null {
  return one<Receipt>('SELECT * FROM receipts WHERE id = ?', [id])
}

export function storeOf(id: number): { store: string | null; address: string | null; merchant: string | null; pib: string | null } | null {
  return one(`SELECT s.name AS store, s.address, m.name AS merchant, m.pib FROM receipts r JOIN stores s ON s.id = r.storeId
    JOIN merchants m ON m.id = s.merchantId WHERE r.id = ?`, [id])
}

export function itemsOf(receiptId: number): Item[] {
  return all<Item>(`SELECT i.*, c.name AS categoryName, c.icon AS categoryIcon, p.name AS parentName FROM items i
    LEFT JOIN categories c ON c.id = i.categoryId LEFT JOIN categories p ON p.id = c.parentId
    WHERE i.receiptId = ? ORDER BY i.position`, [receiptId])
}

export interface ManualInput {
  amount: number; currency: string; categoryId: number | null; occurredAt: number; note: string | null; accountId: number | null
  /** The category was guessed from the name (Android's "✨ Auto"). */
  auto: boolean
}

/** Manual expense = a receipt with one item (exactly as on Android). */
export function addManual(e: ManualInput): number {
  if (e.amount <= 0) throw new Error('amount must be positive')
  return write(() => {
    run(`INSERT INTO receipts (source, type, status, issuedAt, totalAmount, currency, note, createdAt, accountId)
      VALUES ('MANUAL', 'SALE', 'MANUAL', ?, ?, ?, ?, ?, ?)`, [e.occurredAt, e.amount, e.currency, e.note, Date.now(), e.accountId])
    const id = lastId()
    const catName = e.categoryId == null ? null : category(e.categoryId)?.name ?? null
    run(`INSERT INTO items (receiptId, position, name, normalizedName, quantity, unitPrice, totalAmount, categoryId, categorySource)
      VALUES (?, 0, ?, ?, 1000, ?, ?, ?, ?)`, [
      id, e.note ?? catName ?? 'Expense', e.auto && e.note ? normalizeName(e.note) : null, e.amount, e.amount, e.categoryId,
      e.categoryId == null ? null : e.auto ? 'AUTO' : 'MANUAL',
    ])
    return id
  })
}

/** Edit: everything for manual expenses; for tax-office receipts only date, note and account. */
export function updateExpense(id: number, e: ManualInput): void {
  write(() => {
    run('UPDATE receipts SET issuedAt = ?, note = ?, accountId = ? WHERE id = ?', [e.occurredAt, e.note, e.accountId, id])
    const r = receipt(id)
    if (!r || r.storeId != null) return
    run('UPDATE receipts SET totalAmount = ?, currency = ? WHERE id = ?', [e.amount, e.currency, id])
    const items = all<{ id: number }>('SELECT id FROM items WHERE receiptId = ?', [id])
    if (items.length === 1) {
      run(`UPDATE items SET unitPrice = ?, totalAmount = ?, name = COALESCE(?, name), categoryId = ?,
        categorySource = CASE WHEN ? IS NULL THEN NULL WHEN ? THEN 'AUTO' ELSE 'MANUAL' END WHERE id = ?`,
      [e.amount, e.amount, e.note, e.categoryId, e.categoryId, e.auto ? 1 : 0, items[0].id])
    } else if (items.length === 0) {
      run(`INSERT INTO items (receiptId, position, name, quantity, unitPrice, totalAmount, categoryId, categorySource)
        VALUES (?, 0, ?, 1000, ?, ?, ?, 'MANUAL')`, [id, e.note ?? 'Receipt', e.amount, e.amount, e.categoryId])
    }
    if (r.status === 'NO_QR' || r.status === 'RECOGNIZED') run("UPDATE receipts SET status = 'MANUAL' WHERE id = ?", [id])
  })
}

/** Soft delete: to the trash; nothing is lost. */
export function deleteExpense(id: number): void {
  write(() => run('UPDATE receipts SET deletedAt = ? WHERE id = ?', [Date.now(), id]))
}

export function restoreExpense(id: number): void {
  write(() => run('UPDATE receipts SET deletedAt = NULL WHERE id = ?', [id]))
}

/** A category set by hand on a receipt item: becomes my rule for that product name (Android: CategoryRepository). */
export function setItemCategory(itemId: number, categoryId: number): void {
  write(() => {
    const it = one<{ normalizedName: string | null; name: string }>('SELECT normalizedName, name FROM items WHERE id = ?', [itemId])
    if (!it) return
    run("UPDATE items SET categoryId = ?, categorySource = 'MANUAL' WHERE id = ?", [categoryId, itemId])
    const pattern = it.normalizedName
    if (!pattern) return
    const existing = scalar('SELECT id FROM category_rules WHERE pattern = ?', [pattern])
    if (existing == null) run('INSERT INTO category_rules (pattern, categoryId, createdAt) VALUES (?, ?, ?)', [pattern, categoryId, Date.now()])
    else run('UPDATE category_rules SET categoryId = ? WHERE id = ?', [categoryId, existing])
    run(`UPDATE items SET categoryId = ?, categorySource = 'RULE' WHERE normalizedName = ? AND id != ?
      AND (categoryId IS NULL OR categorySource IN ('RULE', 'AUTO'))`, [categoryId, pattern, itemId])
  })
}

/** "✨ Auto" in manual entry: my rule for this name, else nothing yet (the dictionary comes later). */
export function guessByName(name: string): number | null {
  const n = normalizeName(name)
  if (!n) return null
  const v = scalar('SELECT categoryId FROM category_rules WHERE pattern = ? ORDER BY id DESC LIMIT 1', [n])
  return v == null ? null : Number(v)
}

export function addCategory(name: string, parentId: number | null, icon: string | null, color: number | null): number {
  return write(() => {
    const pos = Number(scalar('SELECT COALESCE(MAX(position), 0) + 1 FROM categories') ?? 0)
    run('INSERT INTO categories (name, parentId, color, icon, archived, position) VALUES (?, ?, ?, ?, 0, ?)', [name, parentId, color, icon, pos])
    return lastId()
  })
}

export function updateCategory(id: number, name: string, icon: string | null, color: number | null): void {
  write(() => run('UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ?', [name, icon, color, id]))
}

export interface Rule { id: number; pattern: string; categoryId: number; categoryName: string | null; categoryIcon: string | null; parentName: string | null }

/** My rules, newest first (Android: RulesScreen). */
export function rules(): Rule[] {
  return all<Rule>(`SELECT r.id, r.pattern, r.categoryId, c.name AS categoryName, c.icon AS categoryIcon, p.name AS parentName
    FROM category_rules r LEFT JOIN categories c ON c.id = r.categoryId LEFT JOIN categories p ON p.id = c.parentId
    ORDER BY r.createdAt DESC, r.id DESC`)
}

/** Deleting a rule keeps the categories already set. */
export function deleteRule(id: number): void {
  write(() => run('DELETE FROM category_rules WHERE id = ?', [id]))
}

/** A rule's category changed: items that got it from the rule (or had none) follow; my manual choices stay. */
export function setRuleCategory(id: number, categoryId: number): void {
  write(() => {
    const pattern = scalar('SELECT pattern FROM category_rules WHERE id = ?', [id])
    if (pattern == null) return
    run('UPDATE category_rules SET categoryId = ? WHERE id = ?', [categoryId, id])
    run(`UPDATE items SET categoryId = ?, categorySource = 'RULE' WHERE normalizedName = ?
      AND (categoryId IS NULL OR categorySource IN ('RULE', 'AUTO'))`, [categoryId, String(pattern)])
  })
}
