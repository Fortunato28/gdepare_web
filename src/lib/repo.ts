// Reads and writes, mirroring the Android DAOs (same tables, same meaning of every column).
import { all, one, run, write, lastId, scalar } from './db'
import { normalizeName } from './serbian'
import { converter, type Converter } from './rates'
import { dayKey } from './time'
import { dictionaryKey, guessShopName } from './autocat'
import { queueCorrection } from './catalogShare'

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

/** Currencies whose converted totals are shown too (besides the main one). */
export function shownCurrencies(): string[] {
  return all<{ code: string }>('SELECT code FROM currencies WHERE isShown = 1 ORDER BY position, code').map((r) => r.code)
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
  // My correction teaches the shared catalog too (real product names only).
  const n = scalar('SELECT normalizedName FROM items WHERE id = ?', [itemId])
  if (n != null) queueCorrection(String(n), categoryId)
}

/** "✨ Auto" in manual entry: my rule for this name, then the product dictionary, then the shop dictionary (Android: guessByName). */
export function guessByName(name: string): number | null {
  const n = normalizeName(name)
  if (!n) return null
  const v = scalar('SELECT categoryId FROM category_rules WHERE pattern = ? ORDER BY id DESC LIMIT 1', [n])
  if (v != null) return Number(v)
  const key = dictionaryKey(name)
  if (key) {
    const c = scalar('SELECT id FROM categories WHERE stableKey = ? AND archived = 0 LIMIT 1', [key])
      ?? (key.includes('.') ? scalar('SELECT id FROM categories WHERE stableKey = ? AND archived = 0 LIMIT 1', [key.slice(0, key.lastIndexOf('.'))]) : null)
    if (c != null) return Number(c)
  }
  const shop = guessShopName(name)
  if (shop) {
    const slug = shop.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    const c = scalar(`SELECT id FROM categories WHERE archived = 0 AND (name = ? OR stableKey = ? OR stableKey LIKE '%.' || ?)
      ORDER BY (name = ?) DESC, parentId IS NOT NULL LIMIT 1`, [shop, slug, slug, shop])
    if (c != null) return Number(c)
  }
  return null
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

// Accounts (Android: AccountRepository / AccountDao).
export interface AccountRow extends Account { position: number; createdAt: number; cardMatch: string | null }
export interface AccountBalance { account: AccountRow; balance: number; approximate: boolean; complete: boolean }

export function allAccounts(): AccountRow[] {
  return all<AccountRow>('SELECT * FROM accounts ORDER BY archived, position, name')
}

/** Corrections plus expenses (refunds add), expenses in another currency converted at their day's rate. */
export function accountBalances(conv: Converter = converter()): AccountBalance[] {
  const adj = new Map<number, number>()
  for (const a of all<{ accountId: number; s: number }>('SELECT accountId, SUM(amount) AS s FROM account_adjustments GROUP BY accountId')) adj.set(a.accountId, a.s)
  const spends = all<{ accountId: number; currency: string; totalAmount: number; type: string; at: number }>(
    `SELECT accountId, currency, totalAmount, type, COALESCE(issuedAt, createdAt) AS at FROM receipts
     WHERE accountId IS NOT NULL AND deletedAt IS NULL AND totalAmount IS NOT NULL`)
  return allAccounts().map((a) => {
    let balance = adj.get(a.id) ?? 0, approximate = false, complete = true
    for (const s of spends) {
      if (s.accountId !== a.id) continue
      let amount: number | null = s.totalAmount
      if (s.currency !== a.currency) {
        approximate = true
        amount = conv.convert(s.totalAmount, s.currency, a.currency, dayKey(s.at))
        if (amount == null) { complete = false; continue }
      }
      balance += s.type === 'REFUND' ? amount : -amount
    }
    return { account: a, balance, approximate, complete }
  })
}

export interface AccountInput { name: string; icon: string | null; color: number | null; currency: string; kind: string; cardMatch: string | null; archived: boolean }

export function addAccount(a: AccountInput, startBalance: number): number {
  return write(() => {
    const pos = Number(scalar('SELECT COALESCE(MAX(position), -1) + 1 FROM accounts'))
    run(`INSERT INTO accounts (name, icon, color, currency, kind, cardMatch, isDefault, archived, position, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`, [a.name.trim(), a.icon, a.color, a.currency, a.kind, a.cardMatch?.trim() || null, pos, Date.now()])
    const id = lastId()
    if (scalar('SELECT id FROM accounts WHERE isDefault = 1 AND archived = 0 LIMIT 1') == null) run('UPDATE accounts SET isDefault = (id = ?)', [id])
    if (startBalance !== 0) run("INSERT INTO account_adjustments (accountId, amount, at, note) VALUES (?, ?, ?, 'Start')", [id, startBalance, Date.now()])
    return id
  })
}

export function updateAccount(id: number, a: AccountInput): void {
  write(() => run('UPDATE accounts SET name = ?, icon = ?, color = ?, currency = ?, kind = ?, cardMatch = ?, archived = ? WHERE id = ?',
    [a.name.trim(), a.icon, a.color, a.currency, a.kind, a.cardMatch?.trim() || null, a.archived ? 1 : 0, id]))
}

export function setDefaultAccount(id: number): void {
  write(() => run('UPDATE accounts SET isDefault = (id = ?)', [id]))
}

/** Its expenses and corrections move to [moveTo]; nothing is lost. */
export function deleteAccount(id: number, moveTo: number): void {
  if (id === moveTo) throw new Error('same account')
  write(() => {
    const wasDefault = Number(scalar('SELECT isDefault FROM accounts WHERE id = ?', [id]) ?? 0) === 1
    run('UPDATE receipts SET accountId = ? WHERE accountId = ?', [moveTo, id])
    run('UPDATE account_adjustments SET accountId = ? WHERE accountId = ?', [moveTo, id])
    run('UPDATE recurring_expenses SET accountId = ? WHERE accountId = ?', [moveTo, id])
    run('DELETE FROM accounts WHERE id = ?', [id])
    if (wasDefault) run('UPDATE accounts SET isDefault = (id = ?)', [moveTo])
  })
}

/** "I actually have [target]": the difference is saved as a correction. */
export function setBalance(id: number, target: number): void {
  const current = accountBalances().find((b) => b.account.id === id)?.balance ?? 0
  const diff = target - current
  if (diff !== 0) write(() => run("INSERT INTO account_adjustments (accountId, amount, at, note) VALUES (?, ?, ?, 'Balance set')", [id, diff, Date.now()]))
}

export function setReceiptAccount(receiptId: number, accountId: number | null): void {
  write(() => run('UPDATE receipts SET accountId = ? WHERE id = ?', [accountId, receiptId]))
}

export function accountExpenses(accountId: number): ListRow[] {
  return all<ListRow>(`${LIST} WHERE r.deletedAt IS NULL AND r.accountId = ? ORDER BY occurredAt DESC, r.id DESC`, [accountId])
}

export function adjustments(accountId: number): { id: number; amount: number; at: number; note: string | null }[] {
  return all('SELECT id, amount, at, note FROM account_adjustments WHERE accountId = ? ORDER BY at DESC', [accountId])
}

// Currencies (Android: CurrencyDao).
export function addCurrency(code: string): void {
  write(() => run('INSERT OR IGNORE INTO currencies (code, position, isDefault, isMain, isShown) VALUES (?, (SELECT COALESCE(MAX(position), -1) + 1 FROM currencies), 0, 0, 0)', [code]))
}
export function setMainCurrency(code: string): void {
  write(() => run('UPDATE currencies SET isMain = (code = ?), isShown = (isShown OR code = ?)', [code, code]))
}
export function setCurrencyShown(code: string, shown: boolean): void {
  write(() => run('UPDATE currencies SET isShown = ? WHERE code = ? AND (isMain = 0 OR ? = 1)', [shown ? 1 : 0, code, shown ? 1 : 0]))
}
export function setDefaultCurrency(code: string): void {
  write(() => run('UPDATE currencies SET isDefault = (code = ?)', [code]))
}
export function removeCurrency(code: string): void {
  write(() => run('DELETE FROM currencies WHERE code = ? AND isDefault = 0 AND isMain = 0', [code]))
}

// Inbox and Uncategorized (Android: InboxViewModel, CategorizeDao.observeUncategorized).
export interface UncategorizedName { normalizedName: string; name: string; count: number; total: number; currency: string }

export function uncategorizedNames(): UncategorizedName[] {
  return all<UncategorizedName>(`SELECT i.normalizedName AS normalizedName, MIN(i.name) AS name, COUNT(*) AS count,
    SUM(i.totalAmount) AS total, MIN(r.currency) AS currency
    FROM items i JOIN receipts r ON r.id = i.receiptId
    WHERE i.categoryId IS NULL AND i.normalizedName IS NOT NULL AND r.deletedAt IS NULL AND i.notMine = 0
    GROUP BY i.normalizedName ORDER BY count DESC, total DESC`)
}

export function uncategorizedCount(): number {
  return Number(scalar(`SELECT COUNT(DISTINCT i.normalizedName) FROM items i JOIN receipts r ON r.id = i.receiptId
    WHERE i.categoryId IS NULL AND i.normalizedName IS NOT NULL AND r.deletedAt IS NULL AND i.notMine = 0`) ?? 0)
}

/** A category for a product name: my rule, applied to every item with that name not set by hand. */
export function categorizeName(normalizedName: string, categoryId: number): void {
  write(() => {
    const existing = scalar('SELECT id FROM category_rules WHERE pattern = ?', [normalizedName])
    if (existing == null) run('INSERT INTO category_rules (pattern, categoryId, createdAt) VALUES (?, ?, ?)', [normalizedName, categoryId, Date.now()])
    else run('UPDATE category_rules SET categoryId = ? WHERE id = ?', [categoryId, existing])
    run(`UPDATE items SET categoryId = ?, categorySource = 'RULE' WHERE normalizedName = ?
      AND (categoryId IS NULL OR categorySource IN ('RULE', 'AUTO'))`, [categoryId, normalizedName])
  })
  queueCorrection(normalizedName, categoryId)
}

/** Receipts that need a look: download waiting or failed, no QR, read from a photo. */
export function problemReceipts(): ListRow[] {
  return all<ListRow>(`${LIST} WHERE r.deletedAt IS NULL AND r.status IN ('FAILED', 'NO_QR', 'PENDING', 'RECOGNIZED')
    ORDER BY occurredAt DESC, r.id DESC`)
}

/** All categories, archived ones too (the categories screen). */
export function allCategories(): Category[] {
  return all<Category>('SELECT * FROM categories ORDER BY archived, position, id')
}

/** Archived: hidden from pickers; its expenses keep it. */
export function setCategoryArchived(id: number, archived: boolean): void {
  write(() => run('UPDATE categories SET archived = ? WHERE id = ?', [archived ? 1 : 0, id]))
}

/** Its products, rules and recurring expenses move to [moveTo] (Android: CategoryDao.delete). Not with subcategories. */
export function deleteCategory(id: number, moveTo: number): void {
  if (id === moveTo) throw new Error('same category')
  write(() => {
    if (Number(scalar('SELECT COUNT(*) FROM categories WHERE parentId = ?', [id])) > 0) throw new Error('has subcategories')
    run('UPDATE items SET categoryId = ? WHERE categoryId = ?', [moveTo, id])
    run('UPDATE category_rules SET categoryId = ? WHERE categoryId = ?', [moveTo, id])
    run('UPDATE recurring_expenses SET categoryId = ? WHERE categoryId = ?', [moveTo, id])
    run('DELETE FROM categories WHERE id = ?', [id])
  })
}

/** "✨ Auto" on a product: my rule for its name and the AI's earlier answer are forgotten, to decide again. */
export function forgetItemCategory(itemId: number): void {
  write(() => {
    const n = scalar('SELECT normalizedName FROM items WHERE id = ?', [itemId])
    if (n != null) {
      run('DELETE FROM category_rules WHERE pattern = ?', [n])
      run("DELETE FROM products WHERE normalizedName = ? AND source = 'AI'", [n])
      run("UPDATE items SET categoryId = NULL, categorySource = NULL WHERE normalizedName = ? AND (categorySource IS NULL OR categorySource IN ('RULE', 'AUTO'))", [n])
    }
    run('UPDATE items SET categoryId = NULL, categorySource = NULL WHERE id = ?', [itemId])
  })
}

/** Receipts with products in a category or its subcategories, in a time range; totalAmount = the part in that category. */
export function categoryExpenses(categoryId: number | null, from: number, to: number): ListRow[] {
  const inCat = categoryId == null ? 'i.categoryId IS NULL' : 'i.categoryId IN (SELECT k.id FROM categories k WHERE k.id = ? OR k.parentId = ?)'
  const p = categoryId == null ? [] : [categoryId, categoryId]
  return all<ListRow>(`SELECT * FROM (${LIST.replace('r.totalAmount,', `(SELECT SUM(i.totalAmount) FROM items i WHERE i.receiptId = r.id AND ${inCat}) AS totalAmount,`)}
    WHERE r.deletedAt IS NULL AND EXISTS (SELECT 1 FROM items i WHERE i.receiptId = r.id AND ${inCat})) x
    WHERE occurredAt >= ? AND occurredAt < ? ORDER BY occurredAt DESC, id DESC`, [...p, ...p, from, to])
}
