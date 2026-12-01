import { expensesBetween, earliestExpense, mainCurrency, shownCurrencies, signed, type ListRow } from '../lib/repo'
import { convertAll, type Converted } from '../lib/rates'
import { useDb, argb, navigate } from '../lib/ui'
import { t, locale } from '../lib/i18n'
import { partsOf, monthRange, dayKey, hhmm, ZONE, toEpoch } from '../lib/time'
import { cleanShop } from '../lib/money'
import { TopBar, PrivacyButton, Amount, Icon, ICONS, SnackbarHost } from '../components'
import { importImages } from './Camera'
import { useState } from 'preact/hooks'
import { prefs } from '../lib/prefs'

function monthTitle(y: number, m: number): string {
  const s = new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: ZONE }).format(new Date(toEpoch(y, m, 15, 12)))
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function dayTitle(key: string): string {
  const now = Date.now()
  if (key === dayKey(now)) return t('today')
  if (key === dayKey(now - 86_400_000)) return t('yesterday')
  const [y, m, d] = key.split('-').map(Number)
  return new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: ZONE }).format(new Date(toEpoch(y, m, d, 12)))
}

/** In [to], converted at each purchase's day rate (Android: totalIn). */
export function totalIn(rows: ListRow[], to: string): Converted {
  return convertAll(rows.filter((r) => r.totalAmount != null).map((r) => ({ amount: signed(r), currency: r.currency, at: r.occurredAt })), to)
}

/** A total in the main currency ("≈" if converted); if a rate is missing, the original sums by currency. */
export function Total({ rows, main }: { rows: ListRow[]; main: string }) {
  const c = totalIn(rows, main)
  if (c.complete) return <span>{c.approximate ? '≈ ' : ''}<Amount value={c.amount} currency={main} /></span>
  return <span>{totals(rows, main).filter(([, v]) => v !== 0).map(([cur, v], i) => <>{i > 0 && ' + '}<Amount value={v} currency={cur} /></>)}</span>
}

/** Sums by currency. Main currency first. */
function totals(rows: ListRow[], main: string): [string, number][] {
  const m = new Map<string, number>()
  for (const r of rows) if (r.totalAmount != null) m.set(r.currency, (m.get(r.currency) ?? 0) + signed(r))
  if (!m.has(main)) m.set(main, 0)
  return [...m.entries()].sort((a, b) => (a[0] === main ? -1 : b[0] === main ? 1 : a[0].localeCompare(b[0])))
}

export function title(r: ListRow): string {
  return cleanShop(r.storeName) ?? r.note ?? r.categoryName ?? '—'
}

export function ExpenseRow({ r }: { r: ListRow }) {
  const chips: { text: string; warn?: boolean; color?: number | null }[] = []
  if (r.accountName) chips.push({ text: `${r.accountIcon ?? ''} ${r.accountName}`.trim(), color: r.accountColor })
  if (r.recurringId != null || r.source === 'RECURRING') chips.push({ text: '🔁 ' + t('recurring') })
  if (r.source === 'WALLET') chips.push({ text: '💳 ' + t('no_receipt') })
  if (r.source === 'EMAIL') chips.push({ text: '✉️ ' + t('from_email') })
  if (r.source === 'APP') chips.push({ text: '📲 ' + t('from_app') })
  if (r.type === 'REFUND') chips.push({ text: '↩ ' + t('refund') })
  if (r.status === 'PENDING') chips.push({ text: t('status_pending'), warn: true })
  if (r.status === 'FAILED') chips.push({ text: t('status_failed'), warn: true })
  if (r.status === 'NO_QR') chips.push({ text: t('status_no_qr'), warn: true })
  if (r.status === 'RECOGNIZED') chips.push({ text: '📷 ' + t('status_recognized') })
  const name = title(r)
  const sub = [r.categoryName && r.categoryName !== name ? r.categoryName : null, hhmm(r.occurredAt)].filter(Boolean).join(' · ')
  return (
    <button class="row" onClick={() => navigate(`/receipt/${r.id}`)}>
      <span class="cat-dot" style={{ background: argb(r.categoryColor, 0.28) }}>{r.categoryIcon ?? '🧾'}</span>
      <span class="main">
        <div class="title">{name}</div>
        <div class="sub">{sub}</div>
        {chips.length > 0 && <div>{chips.map((c) => <span class={'chip' + (c.warn ? ' warn' : '')} style={c.color != null ? { background: argb(c.color, 0.3) } : undefined}>{c.text}</span>)}</div>}
      </span>
      <span class="amt">{r.totalAmount == null ? '—' : <Amount value={signed(r)} currency={r.currency} />}</span>
    </button>
  )
}

export function Home({ month }: { month?: string }) {
  useDb()
  const [menu, setMenu] = useState(false)
  const now = partsOf(Date.now())
  const [y, m] = month ? month.split('-').map(Number) : [now.y, now.m]
  const [from, to] = monthRange(y, m)
  const rows = expensesBetween(from, to)
  const main = mainCurrency()
  const secondary = shownCurrencies().filter((c) => c !== main)
  const days = new Map<string, ListRow[]>()
  for (const r of rows) { const k = dayKey(r.occurredAt); days.set(k, [...(days.get(k) ?? []), r]) }
  const isCurrent = !month
  const earliest = earliestExpense()
  const prev = m === 1 ? [y - 1, 12] : [y, m - 1]
  const next = m === 12 ? [y + 1, 1] : [y, m + 1]
  const key = (a: number[]) => `${a[0]}-${String(a[1]).padStart(2, '0')}`
  const hasEarlier = earliest != null && earliest < from
  const nextIsFuture = next[0] > now.y || (next[0] === now.y && next[1] > now.m)

  return (
    <>
      {isCurrent ? (
        <TopBar backButton={false} title={<span class="brand"><img src="./icons/icon.svg" alt="" />GdePare</span>}>
          <PrivacyButton />
          <button class="icon-btn" aria-label={t('settings')} onClick={() => navigate('/settings')}><Icon d={ICONS.GEAR} /></button>
          <button class="icon-btn" aria-label={t('more')} onClick={() => setMenu(!menu)}><Icon d={ICONS.MORE} /></button>
          {menu && (
            <div class="menu-back" onClick={() => setMenu(false)}>
              <div class="menu" role="menu">
                <button role="menuitem" onClick={() => navigate('/recurring')}>🔁 {t('recurring_title')}</button>
                <button role="menuitem" onClick={() => navigate('/trash')}>🗑️ {t('trash')}</button>
              </div>
            </div>
          )}
        </TopBar>
      ) : (
        <TopBar title={monthTitle(y, m)}>
          <button class="icon-btn" aria-label="‹" disabled={!hasEarlier} onClick={() => navigate('/history/' + key(prev))}>‹</button>
          <button class="icon-btn" aria-label="›" onClick={() => navigate(nextIsFuture || (next[0] === now.y && next[1] === now.m) ? '/' : '/history/' + key(next))}>›</button>
          <PrivacyButton />
        </TopBar>
      )}
      <main class={isCurrent ? 'content with-bar' : 'content'}>
        <div class="month-card" onClick={() => isCurrent && hasEarlier && navigate('/history/' + key(prev))}>
          <div class="label">{monthTitle(y, m)}</div>
          <div class="total"><Total rows={rows} main={main} /></div>
          {secondary.map((cur) => { const c = totalIn(rows, cur); return c.complete && <div class="extra">≈ <Amount value={c.amount} currency={cur} /></div> })}
        </div>
        {rows.length === 0 && <p class="muted center">{t('no_expenses')}</p>}
        {[...days.entries()].map(([k, list]) => {
          return (
            <section>
              <div class="day-head"><span>{dayTitle(k)}</span><Total rows={list} main={main} /></div>
              <div class="day-card">{list.map((r) => <ExpenseRow r={r} />)}</div>
            </section>
          )
        })}
        {hasEarlier && (
          <p class="center"><button class="btn outline" onClick={() => navigate('/history/' + key(prev))}>{t('earlier_months')}</button></p>
        )}
      </main>
      {isCurrent && (
        <div class="fabs">
          {prefs.showGalleryButton && <label class="fab small" aria-label={t('from_gallery')} title={t('from_gallery')}>🖼
            <input type="file" accept="image/*" multiple hidden onChange={(e) => {
              const f = (e.target as HTMLInputElement).files
              if (f?.length) void importImages(f)
              ;(e.target as HTMLInputElement).value = ''
            }} />
          </label>}
          {prefs.showAddButton && <button class="fab small" aria-label={t('add_expense')} onClick={() => navigate('/add')}>+</button>}
        </div>
      )}
      <SnackbarHost />
    </>
  )
}
