import { useState } from 'preact/hooks'
import { TopBar, Dialog } from '../components'
import { currencies, addCurrency, setMainCurrency, setCurrencyShown, setDefaultCurrency, removeCurrency } from '../lib/repo'
import { latestRatesDate, updateRates } from '../lib/rates'
import { t, locale } from '../lib/i18n'
import { useDb } from '../lib/ui'

const names = () => { try { return new Intl.DisplayNames([locale()], { type: 'currency' }) } catch { return null } }
const ALL: string[] = (() => {
  try { return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('currency') } catch { return ['RSD', 'EUR', 'USD', 'GBP', 'CHF', 'HUF', 'BAM', 'MKD', 'GEL', 'THB', 'TRY', 'RUB'] }
})()

/** Main currency, converted currencies, currency of new expenses, exchange rates (Android: CurrenciesScreen). */
export function Currencies() {
  useDb()
  const list = currencies()
  const dn = names()
  const name = (c: string) => dn?.of(c) ?? c
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [updating, setUpdating] = useState<'idle' | 'busy' | 'failed'>('idle')
  const latest = latestRatesDate()
  const fmtDay = (d: string) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'))
  const found = ALL.filter((c) => !list.some((x) => x.code === c))
    .filter((c) => !query || c.toLowerCase().includes(query.toLowerCase()) || name(c).toLowerCase().includes(query.toLowerCase()))
  return (
    <>
      <TopBar title={t('currencies')} />
      <main class="content">
        <h3 class="section">{t('totals_currency')}</h3>
        <p class="muted small">{t('totals_currency_hint')}</p>
        <div class="group">
          {list.map((c) => (
            <div class="list-item">
              <input type="checkbox" class="check" aria-label={c.code} checked={!!c.isShown || !!c.isMain} disabled={!!c.isMain}
                onChange={(e) => setCurrencyShown(c.code, (e.target as HTMLInputElement).checked)} />
              <span class="main"><div>{c.code}</div><div class="sub">{name(c.code)}</div></span>
              {c.isMain ? <span class="chip">{t('main_currency')}</span> : <button class="text-btn" onClick={() => setMainCurrency(c.code)}>{t('make_main')}</button>}
            </div>
          ))}
        </div>
        <p class="muted small">
          {latest ? t('rates_updated', fmtDay(latest)) : t('rates_never')}{' '}
          <button class="text-btn" disabled={updating === 'busy'} onClick={async () => { setUpdating('busy'); setUpdating((await updateRates()) ? 'idle' : 'failed') }}>
            {updating === 'busy' ? '…' : t('update_now')}
          </button>
          {updating === 'failed' && <span class="err">{t('rates_failed')}</span>}
        </p>
        <h3 class="section">{t('new_expense_currency')}</h3>
        <div class="segmented">
          {list.map((c) => <button class={c.isDefault ? 'on' : ''} onClick={() => setDefaultCurrency(c.code)}>{c.code}</button>)}
        </div>
        <h3 class="section">{t('your_currencies')}</h3>
        <div class="group">
          {list.map((c) => (
            <div class="list-item">
              <span class="main"><div>{c.code} · {name(c.code)}</div></span>
              {!c.isMain && !c.isDefault && <button class="icon-btn" aria-label={t('remove')} onClick={() => removeCurrency(c.code)}>🗑️</button>}
            </div>
          ))}
          <button class="list-item" onClick={() => setAdding(true)}><span class="main" style={{ color: 'var(--primary)' }}>＋ {t('add_currency')}</span></button>
        </div>
      </main>
      {adding && (
        <Dialog title={t('add_currency')} onClose={() => setAdding(false)} actions={<button class="text-btn" onClick={() => setAdding(false)}>{t('cancel')}</button>}>
          <input class="input" placeholder={t('search')} value={query} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
          <div style={{ maxHeight: '50vh', overflow: 'auto', marginTop: 8 }}>
            {found.slice(0, 80).map((c) => (
              <button class="list-item" onClick={() => { addCurrency(c); setAdding(false); setQuery(''); void updateRates() }}>
                <span class="main"><div>{c}</div><div class="sub">{name(c)}</div></span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  )
}
