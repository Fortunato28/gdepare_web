import { TopBar, PrivacyButton, Amount } from '../components'
import { categoryExpenses, category, signed, mainCurrency } from '../lib/repo'
import { t, locale } from '../lib/i18n'
import { useDb } from '../lib/ui'
import { toEpoch } from '../lib/time'
import { plusDays } from '../lib/recurring'
import { convertAll } from '../lib/rates'
import { ExpenseRow } from './Home'

const at = (d: string) => { const [y, m, day] = d.split('-').map(Number); return toEpoch(y, m, day) }

/** Expenses with products in a category (and its subcategories) in a period, from Statistics (Android: CategoryReceipts). */
export function CategoryExpenses({ id, from, to }: { id: number | null; from: string; to: string }) {
  useDb()
  const c = id == null ? null : category(id)
  const rows = categoryExpenses(id, at(from), at(plusDays(to, 1)))
  const main = mainCurrency()
  const total = convertAll(rows.filter((r) => r.totalAmount != null).map((r) => ({ amount: signed(r), currency: r.currency, at: r.occurredAt })), main)
  const f = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const fmt = (d: string) => f.format(new Date(d + 'T12:00:00Z'))
  return (
    <>
      <TopBar title={c ? `${c.icon ?? ''} ${c.name}` : t('uncategorized')}><PrivacyButton /></TopBar>
      <main class="content">
        <div class="month-card">
          <div class="label">{fmt(from)} – {fmt(to)}</div>
          <div class="total">{total.approximate ? '≈ ' : ''}<Amount value={total.amount} currency={main} /></div>
          <div class="small">{t('category_part_hint')}</div>
        </div>
        {rows.length === 0 ? <p class="muted center">{t('no_expenses_period')}</p> : <div class="day-card">{rows.map((r) => <ExpenseRow r={r} />)}</div>}
      </main>
    </>
  )
}
