import { useEffect, useRef, useState } from 'preact/hooks'
import { TopBar, snackbar, SnackbarHost } from '../components'
import { CategoryPicker, categoryLabel } from '../CategoryPicker'
import { t } from '../lib/i18n'
import { parseMoney, moneyToInput } from '../lib/money'
import { dateInput, timeInput, fromInputs } from '../lib/time'
import {
  accounts, currencies, defaultAccountId, defaultCurrency, addManual, updateExpense, receipt, itemsOf, guessByName,
} from '../lib/repo'
import { back } from '../lib/ui'
import { autoCategorize } from '../lib/autocat'

interface Draft { name: string; amount: string; currency: string; date: string; time: string; category: number | 'auto' | null; account: number | null }
const DRAFT_KEY = 'gdepare.draft.add'

/** New or edited expense. "Save" is always at the top; a new expense's draft survives leaving the screen. */
export function Entry({ editId }: { editId?: number }) {
  const existing = editId ? receipt(editId) : null
  const fiscal = existing?.storeId != null
  const initial = (): Draft => {
    if (existing) {
      const items = itemsOf(existing.id)
      const at = existing.issuedAt ?? existing.createdAt
      return {
        name: existing.note ?? '', amount: existing.totalAmount != null ? moneyToInput(existing.totalAmount) : '',
        currency: existing.currency, date: dateInput(at), time: timeInput(at),
        category: items.length === 1 ? items[0].categoryId : null, account: existing.accountId,
      }
    }
    try {
      const saved = localStorage.getItem(DRAFT_KEY)
      if (saved) return JSON.parse(saved)
    } catch { /* ignore */ }
    const now = Date.now()
    return { name: '', amount: '', currency: defaultCurrency(), date: dateInput(now), time: timeInput(now), category: 'auto', account: defaultAccountId() }
  }
  const [d, setD] = useState<Draft>(initial)
  const [hadDraft] = useState(() => !existing && localStorage.getItem(DRAFT_KEY) != null)
  const [errors, setErrors] = useState<{ amount?: boolean; category?: boolean }>({})
  const nameRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!existing) nameRef.current?.focus() }, [])
  const update = (p: Partial<Draft>) => {
    const next = { ...d, ...p }
    setD(next)
    if (!existing) localStorage.setItem(DRAFT_KEY, JSON.stringify(next))
  }
  const guess = d.category === 'auto' && d.name.trim() ? guessByName(d.name) : null

  const save = () => {
    const amount = parseMoney(d.amount)
    const errs = { amount: !fiscal && (amount == null || amount <= 0), category: !fiscal && d.category == null }
    setErrors(errs)
    if (errs.amount || errs.category) { snackbar(errs.amount ? t('need_amount') : t('need_category')); return }
    const auto = d.category === 'auto'
    const input = {
      amount: amount ?? 0, currency: d.currency, categoryId: auto ? guess : (d.category as number | null),
      occurredAt: fromInputs(d.date, d.time), note: d.name.trim() || null, accountId: d.account, auto,
    }
    if (existing) updateExpense(existing.id, input)
    else { addManual(input); localStorage.removeItem(DRAFT_KEY) }
    void autoCategorize()
    back()
  }

  return (
    <>
      <TopBar title={existing ? t('edit_expense') : t('add_expense')}>
        <button class="text-btn" onClick={save}>{t('save')}</button>
      </TopBar>
      <main class="content">
        {hadDraft && (
          <p class="small muted">
            <button class="text-btn" onClick={() => { localStorage.removeItem(DRAFT_KEY); location.reload() }}>{t('discard')} ✕</button>
          </p>
        )}
        <label class="field"><span>{t('name')}</span>
          <input ref={nameRef} class="input" value={d.name} placeholder={t('name_hint')} enterKeyHint="next"
            onInput={(e) => update({ name: e.currentTarget.value })}
            onKeyDown={(e) => { if (e.key === 'Enter') (document.getElementById('amount') as HTMLInputElement)?.focus() }} />
        </label>
        <div class="inline">
          <label class="field" style={{ flex: 2 }}><span>{t('amount')}</span>
            <input id="amount" class={'input big' + (errors.amount ? ' error' : '')} inputMode="decimal" value={d.amount} disabled={fiscal}
              onInput={(e) => update({ amount: e.currentTarget.value })} />
          </label>
          <label class="field"><span>{t('currency')}</span>
            <select class="input big" value={d.currency} disabled={fiscal} onChange={(e) => update({ currency: e.currentTarget.value })}>
              {currencies().map((c) => <option value={c.code}>{c.code}</option>)}
            </select>
          </label>
        </div>
        <div class="inline">
          <label class="field"><span>{t('date')}</span>
            <input type="date" class="input" value={d.date} onInput={(e) => update({ date: e.currentTarget.value })} />
          </label>
          <label class="field"><span>{t('time')}</span>
            <input type="time" class="input" value={d.time} onInput={(e) => update({ time: e.currentTarget.value })} />
          </label>
        </div>
        <label class="field"><span>{t('account')}</span>
          <select class="input" value={d.account ?? ''} onChange={(e) => update({ account: e.currentTarget.value ? Number(e.currentTarget.value) : null })}>
            <option value="">—</option>
            {accounts().map((a) => <option value={a.id}>{a.icon} {a.name} · {a.currency}</option>)}
          </select>
        </label>
        {!fiscal && (
          <div class="field">
            <span class={errors.category ? 'err' : ''}>{t('category')}</span>
            <CategoryPicker value={d.category} create onChange={(v) => update({ category: v })}
              auto={existing ? undefined : { hint: categoryLabel(guess) }} />
          </div>
        )}
      </main>
      <SnackbarHost />
    </>
  )
}
