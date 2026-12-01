import { useState } from 'preact/hooks'
import { TopBar, PrivacyButton, Amount, Dialog, Private } from '../components'
import {
  accountBalances, addAccount, updateAccount, deleteAccount, setDefaultAccount, setBalance, accountExpenses, adjustments, currencies,
  type AccountBalance, type AccountInput, type AccountRow,
} from '../lib/repo'
import { t, locale } from '../lib/i18n'
import { useDb, navigate, argb, back } from '../lib/ui'
import { parseMoney, moneyToInput } from '../lib/money'
import { ZONE } from '../lib/time'
import { ExpenseRow } from './Home'
import { ICONS as EMOJIS, COLORS } from './Categories'

/** "-1.234,50" -> -123450; the sign is allowed here (a card can be in debt). */
function parseSigned(s: string): number | null {
  const neg = s.trim().startsWith('-')
  const v = parseMoney(s.trim().replace(/^-/, ''))
  return v == null ? null : neg ? -v : v
}

function BalanceText({ b }: { b: AccountBalance }) {
  return <>{b.approximate ? '≈ ' : ''}<Amount value={b.balance} currency={b.account.currency} /></>
}

/** All accounts with their balances (Android: AccountsScreen): cards tinted with the account's colour. */
export function Accounts() {
  useDb()
  const list = accountBalances()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <TopBar title={t('accounts')} backButton={false}>
        <PrivacyButton />
        <button class="text-btn" aria-label={t('add_account')} onClick={() => setAdding(true)}>＋</button>
      </TopBar>
      <main class="content with-bar">
        {list.map((b) => (
          <button class="account-card" style={{ background: argb(b.account.color, 0.22), opacity: b.account.archived ? 0.6 : 1 }}
            onClick={() => navigate('/account/' + b.account.id)}>
            <span class="round-icon" style={{ background: argb(b.account.color, 0.45) }}>{b.account.icon ?? '💳'}</span>
            <span class="main">
              <div class="title">{b.account.name}</div>
              <div class="sub">
                {b.account.isDefault ? t('default_label') : ''}{b.account.archived ? (b.account.isDefault ? ' · ' : '') + t('archived') : ''}
                {b.account.cardMatch && <Private>{(b.account.isDefault || b.account.archived ? ' · ' : '') + t('card_short', b.account.cardMatch)}</Private>}
              </div>
            </span>
            <span class="amt"><BalanceText b={b} /></span>
          </button>
        ))}
        {list.some((b) => !b.complete) && <p class="muted small">{t('rates_missing')}</p>}
        <p class="muted small">{t('accounts_hint')}</p>
      </main>
      {adding && <AccountEditor onClose={() => setAdding(false)} />}
    </>
  )
}

/** One account: balance, set balance, its expenses and corrections (Android: AccountScreen). */
export function AccountView({ id }: { id: number }) {
  useDb()
  const b = accountBalances().find((x) => x.account.id === id)
  const [editing, setEditing] = useState(false)
  const [settingBalance, setSettingBalance] = useState(false)
  if (!b) return <TopBar title={t('accounts')} />
  const rows = accountExpenses(id)
  const adj = adjustments(id)
  const fmt = (ms: number) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: ZONE }).format(new Date(ms))
  return (
    <>
      <TopBar title={b.account.name}>
        <PrivacyButton />
        <button class="text-btn" onClick={() => setEditing(true)}>{t('edit')}</button>
      </TopBar>
      <main class="content">
        <div class="month-card" style={{ background: argb(b.account.color, 0.3), color: 'var(--on-bg)' }}>
          <div class="label">{b.account.icon} {b.account.name}{b.account.isDefault ? ' · ' + t('default_label') : ''}</div>
          <div class="total"><BalanceText b={b} /></div>
          {!b.complete && <div class="small">{t('rates_missing')}</div>}
        </div>
        <p class="center"><button class="btn outline" onClick={() => setSettingBalance(true)}>{t('set_balance')}</button></p>
        {rows.length > 0 && <div class="day-card">{rows.map((r) => <ExpenseRow r={r} />)}</div>}
        {adj.length > 0 && (
          <div class="card low">
            <div class="muted small">{t('corrections')}</div>
            <table class="items"><tbody>
              {adj.map((a) => <tr><td>{fmt(a.at)}{a.note === 'Start' ? ' · ' + t('start_balance') : ''}</td>
                <td style={{ textAlign: 'right' }}>{a.amount > 0 ? '+' : ''}<Amount value={a.amount} currency={b.account.currency} /></td></tr>)}
            </tbody></table>
          </div>
        )}
      </main>
      {editing && <AccountEditor account={b.account} onClose={() => setEditing(false)} />}
      {settingBalance && <SetBalanceDialog b={b} onClose={() => setSettingBalance(false)} />}
    </>
  )
}

function SetBalanceDialog({ b, onClose }: { b: AccountBalance; onClose: () => void }) {
  const [v, setV] = useState(moneyToInput(b.balance < 0 ? -b.balance : b.balance).replace(/^/, b.balance < 0 ? '-' : ''))
  const parsed = parseSigned(v)
  return (
    <Dialog title={t('set_balance')} onClose={onClose} actions={<>
      <button class="text-btn" onClick={onClose}>{t('cancel')}</button>
      <button class="text-btn" disabled={parsed == null} onClick={() => { if (parsed != null) { setBalance(b.account.id, parsed); onClose() } }}>{t('save')}</button>
    </>}>
      <p class="muted small">{t('set_balance_hint')}</p>
      <label class="field"><span>{b.account.currency}</span>
        <input class="input big" inputMode="decimal" value={v} onInput={(e) => setV((e.target as HTMLInputElement).value)} />
      </label>
    </Dialog>
  )
}

/** Add or edit an account; delete moves its expenses to another one. */
function AccountEditor({ account, onClose }: { account?: AccountRow; onClose: () => void }) {
  const codes = currencies().map((c) => c.code)
  const [a, setA] = useState<AccountInput>(account
    ? { name: account.name, icon: account.icon, color: account.color, currency: account.currency, kind: account.kind, cardMatch: account.cardMatch, archived: !!account.archived }
    : { name: '', icon: '💳', color: COLORS[3], currency: codes[0] ?? 'RSD', kind: 'BANK', cardMatch: null, archived: false })
  const [start, setStart] = useState('')
  const [error, setError] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const others = accountBalances().filter((x) => x.account.id !== account?.id).map((x) => x.account)
  const [moveTo, setMoveTo] = useState<number | null>(others[0]?.id ?? null)
  const save = () => {
    if (!a.name.trim()) { setError(true); return }
    if (account) updateAccount(account.id, a)
    else addAccount(a, parseSigned(start) ?? 0)
    onClose()
  }
  if (deleting && account) {
    return (
      <Dialog title={t('delete_account_title', account.name)} onClose={() => setDeleting(false)} actions={<>
        <button class="text-btn" onClick={() => setDeleting(false)}>{t('cancel')}</button>
        {moveTo != null && <button class="text-btn" style={{ color: 'var(--error)' }} onClick={() => { deleteAccount(account.id, moveTo); onClose(); back() }}>{t('delete')}</button>}
      </>}>
        {others.length === 0 ? <p>{t('delete_account_last')}</p> : (
          <>
            <p>{t('delete_account_move')}</p>
            <select class="input" value={moveTo ?? ''} onChange={(e) => setMoveTo(Number((e.target as HTMLSelectElement).value))}>
              {others.map((o) => <option value={o.id}>{o.icon} {o.name}</option>)}
            </select>
          </>
        )}
      </Dialog>
    )
  }
  return (
    <Dialog title={account ? t('edit_account') : t('add_account')} onClose={onClose} actions={<>
      {account && <button class="text-btn" style={{ color: 'var(--error)', marginRight: 'auto' }} onClick={() => setDeleting(true)}>{t('delete')}</button>}
      <button class="text-btn" onClick={onClose}>{t('cancel')}</button>
      <button class="text-btn" onClick={save}>{t('save')}</button>
    </>}>
      <div style={{ maxHeight: '65vh', overflow: 'auto' }}>
        <label class="field"><span>{t('name')}</span>
          <input class={'input' + (error && !a.name.trim() ? ' error' : '')} value={a.name} onInput={(e) => setA({ ...a, name: (e.target as HTMLInputElement).value })} />
        </label>
        <div class="segmented">
          {(['BANK', 'CASH'] as const).map((k) => <button class={a.kind === k ? 'on' : ''} onClick={() => setA({ ...a, kind: k })}>{t(k === 'CASH' ? 'kind_cash' : 'kind_bank')}</button>)}
        </div>
        <label class="field"><span>{t('currency')}</span>
          <select class="input" value={a.currency} onChange={(e) => setA({ ...a, currency: (e.target as HTMLSelectElement).value })}>
            {codes.map((c) => <option value={c}>{c}</option>)}
          </select>
        </label>
        {!account && (
          <label class="field"><span>{t('start_balance')}</span>
            <input class="input" inputMode="decimal" placeholder="0" value={start} onInput={(e) => setStart((e.target as HTMLInputElement).value)} />
          </label>
        )}
        <label class="field"><span>{t('card_match')}</span>
          <input class="input" placeholder={t('card_match_hint')} value={a.cardMatch ?? ''} onInput={(e) => setA({ ...a, cardMatch: (e.target as HTMLInputElement).value })} />
        </label>
        <div class="muted small" style={{ margin: '10px 0 4px' }}>{t('icon')}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2, maxHeight: 120, overflow: 'auto' }}>
          {['💳', '💵', '🏦', '💶', '💷', '💴', '🪙', '👛', ...EMOJIS].map((i) => (
            <button class="icon-btn" style={a.icon === i ? { background: 'var(--c-highest)' } : undefined} onClick={() => setA({ ...a, icon: i })}>{i}</button>
          ))}
        </div>
        <div class="muted small" style={{ margin: '10px 0 4px' }}>{t('colour')}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {COLORS.map((c) => <button aria-label={t('colour')} style={{ width: 30, height: 30, borderRadius: 15, border: a.color === c ? '3px solid var(--on-bg)' : 0, background: argb(c) }}
            onClick={() => setA({ ...a, color: c })} />)}
        </div>
        {account && (
          <>
            <label class="radio-row"><input type="checkbox" checked={a.archived} onChange={(e) => setA({ ...a, archived: (e.target as HTMLInputElement).checked })} />
              <span>{t('archive_account')}</span></label>
            {!account.isDefault && <button class="btn outline" onClick={() => { setDefaultAccount(account.id); onClose() }}>{t('default_account')}</button>}
          </>
        )}
      </div>
    </Dialog>
  )
}
