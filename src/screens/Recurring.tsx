import { useState } from 'preact/hooks'
import { TopBar, PrivacyButton, Amount, Dialog } from '../components'
import { CategoryPicker, categoryLabel } from '../CategoryPicker'
import { recurringList, recurringById, saveRecurring, deleteRecurring, nextDate, recurringFromReceipt, linkReceipt, type RecurringInput, type Frequency } from '../lib/recurring'
import { accounts, currencies, defaultCurrency, defaultAccountId, category } from '../lib/repo'
import { t, locale } from '../lib/i18n'
import { useDb, navigate, back, argb } from '../lib/ui'
import { parseMoney, moneyToInput } from '../lib/money'
import { dayKey } from '../lib/time'

const fmtDay = (d: string) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'))
const FREQS: [Frequency, 'freq_days' | 'freq_weeks' | 'freq_months' | 'freq_years'][] = [
  ['EVERY_N_DAYS', 'freq_days'], ['WEEKLY', 'freq_weeks'], ['MONTHLY', 'freq_months'], ['YEARLY', 'freq_years'],
]

/** Subscriptions, rent and the like (Android: RecurringListScreen). */
export function RecurringList() {
  useDb()
  const list = recurringList()
  return (
    <>
      <TopBar title={t('recurring_title')}>
        <PrivacyButton />
        <button class="text-btn" aria-label={t('add_recurring')} onClick={() => navigate('/recurring/new')}>＋</button>
      </TopBar>
      <main class="content">
        <p class="muted small">{t('recurring_hint')}</p>
        {list.map((r) => {
          const c = category(r.categoryId)
          const next = r.paused ? null : nextDate(r)
          return (
            <button class="account-card" style={{ background: argb(c?.color, 0.2), opacity: r.paused ? 0.6 : 1 }} onClick={() => navigate('/recurring/' + r.id)}>
              <span class="round-icon" style={{ background: argb(c?.color, 0.4) }}>{c?.icon ?? '🔁'}</span>
              <span class="main">
                <div class="title">{r.name || c?.name}</div>
                <div class="sub">{r.paused ? t('paused') : next ? t('next_on', fmtDay(next)) : t('no_end')}</div>
              </span>
              <span class="amt"><Amount value={r.amount} currency={r.currency} /></span>
            </button>
          )
        })}
        <p class="center"><button class="btn outline" onClick={() => navigate('/recurring/new')}>＋ {t('add_recurring')}</button></p>
      </main>
    </>
  )
}

/** Add or edit one; [fromReceipt]: "Make recurring" on a receipt (that receipt is the first payment). */
export function RecurringEditor({ id, fromReceipt }: { id: number | null; fromReceipt?: number }) {
  const [r, setR] = useState<RecurringInput>(() => {
    if (id) { const x = recurringById(id); if (x) return x }
    if (fromReceipt) { const x = recurringFromReceipt(fromReceipt); if (x) return x }
    return { name: '', amount: 0, currency: defaultCurrency(), categoryId: 0, accountId: defaultAccountId(), frequency: 'MONTHLY', interval: 1,
      startDate: dayKey(Date.now()), endDate: null, paused: 0, lastCreatedDate: null }
  })
  const [amount, setAmount] = useState(r.amount ? moneyToInput(r.amount) : '')
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (p: Partial<RecurringInput>) => setR({ ...r, ...p })
  const save = () => {
    const v = parseMoney(amount)
    if (v == null || v <= 0) { setError(t('need_amount')); return }
    if (!r.categoryId) { setError(t('need_category')); return }
    // A new one starting in the past back-fills from its start; editing keeps what was already created.
    const saved = saveRecurring({ ...r, amount: v, name: r.name.trim() })
    if (fromReceipt) linkReceipt(fromReceipt, saved)
    back()
  }
  const cat = r.categoryId ? category(r.categoryId) : null
  return (
    <>
      <TopBar title={t('edit_recurring')}>
        <button class="text-btn" onClick={save}>{t('save')}</button>
      </TopBar>
      <main class="content">
        <label class="field"><span>{t('recurring_name')}</span>
          <input class="input" value={r.name} onInput={(e) => set({ name: (e.target as HTMLInputElement).value })} />
        </label>
        <div class="inline">
          <label class="field" style={{ flex: 2 }}><span>{t('amount')}</span>
            <input class="input big" id="amount" inputMode="decimal" value={amount} onInput={(e) => setAmount((e.target as HTMLInputElement).value)} />
          </label>
          <label class="field"><span>{t('currency')}</span>
            <select class="input big" value={r.currency} onChange={(e) => set({ currency: (e.target as HTMLSelectElement).value })}>
              {currencies().map((c) => <option value={c.code}>{c.code}</option>)}
            </select>
          </label>
        </div>
        <label class="field"><span>{t('category')}</span>
          <button class="input" style={{ textAlign: 'left' }} onClick={() => setPicking(true)}>{cat ? `${cat.icon ?? ''} ${categoryLabel(cat.id) ?? cat.name}` : '—'}</button>
        </label>
        <label class="field"><span>{t('account')}</span>
          <select class="input" value={r.accountId ?? ''} onChange={(e) => set({ accountId: (e.target as HTMLSelectElement).value ? Number((e.target as HTMLSelectElement).value) : null })}>
            {accounts().map((a) => <option value={a.id}>{a.icon} {a.name}</option>)}
          </select>
        </label>
        <div class="field"><span>{t('repeat')}</span>
          <div class="inline" style={{ alignItems: 'center' }}>
            <span style={{ flex: 'none' }}>{t('every')}</span>
            <input class="input" type="number" min={1} max={365} style={{ flex: 'none', width: 80 }} value={r.interval}
              onInput={(e) => set({ interval: Math.max(1, Number((e.target as HTMLInputElement).value) || 1) })} />
            <select class="input" value={r.frequency} onChange={(e) => set({ frequency: (e.target as HTMLSelectElement).value as Frequency })}>
              {FREQS.map(([f, k]) => <option value={f}>{t(k)}</option>)}
            </select>
          </div>
        </div>
        <div class="inline">
          <label class="field"><span>{t('first_payment')}</span>
            <input class="input" type="date" value={r.startDate} disabled={!!id && r.lastCreatedDate != null} onChange={(e) => set({ startDate: (e.target as HTMLInputElement).value })} />
          </label>
          <label class="field"><span>{t('end_date')}</span>
            <input class="input" type="date" value={r.endDate ?? ''} onChange={(e) => set({ endDate: (e.target as HTMLInputElement).value || null })} />
          </label>
        </div>
        {!id && !fromReceipt && r.startDate < dayKey(Date.now()) && <p class="muted small">{t('past_start_hint')}</p>}
        <label class="radio-row"><input type="checkbox" checked={!!r.paused} onChange={(e) => set({ paused: (e.target as HTMLInputElement).checked ? 1 : 0 })} /><span>{t('pause')}</span></label>
        {error && <p class="err">{error}</p>}
        <p class="center"><button class="btn" onClick={save}>{t('save')}</button></p>
        {id && <p class="center"><button class="btn danger" onClick={() => setConfirmDelete(true)}>{t('delete')}</button></p>}
      </main>
      {picking && (
        <Dialog title={t('category')} onClose={() => setPicking(false)} actions={<button class="text-btn" onClick={() => setPicking(false)}>{t('done')}</button>}>
          <div style={{ maxHeight: '60vh', overflow: 'auto' }}>
            <CategoryPicker value={r.categoryId || null} create onChange={(v) => {
              if (typeof v !== 'number') return
              set({ categoryId: v })
              // A subcategory is the final choice; a category opens to offer its subcategories (then Done).
              if (category(v)?.parentId != null) setPicking(false)
            }} />
          </div>
        </Dialog>
      )}
      {confirmDelete && id && (
        <Dialog onClose={() => setConfirmDelete(false)} actions={<>
          <button class="text-btn" onClick={() => setConfirmDelete(false)}>{t('cancel')}</button>
          <button class="text-btn" style={{ color: 'var(--error)' }} onClick={() => { deleteRecurring(id); back() }}>{t('delete')}</button>
        </>}>{t('delete_recurring_text')}</Dialog>
      )}
    </>
  )
}
