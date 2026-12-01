import { useMemo, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { TopBar, PrivacyButton, Amount, Dialog } from '../components'
import { t, locale } from '../lib/i18n'
import { useDb, navigate, argb } from '../lib/ui'
import { dayKey, ZONE } from '../lib/time'
import { formatMoney } from '../lib/money'
import { prefs } from '../lib/prefs'
import { mainCurrency, allAccounts } from '../lib/repo'
import { all } from '../lib/db'
import { converter } from '../lib/rates'
import { recurringList } from '../lib/recurring'
import { computeStats, statItems, periodOf, previousPeriod, nextPeriod, type Period, type PeriodKind, type CategoryInfo } from '../lib/stats'

// Statistics (Android: StatsScreen). Charts: one hue for magnitude, values on tap, no pie charts
// (category colours are chosen by the user and are not checked for contrast: categories are a list with share bars).

const KINDS: [PeriodKind, 'period_week' | 'period_month' | 'period_year' | 'period_custom'][] = [
  ['WEEK', 'period_week'], ['MONTH', 'period_month'], ['YEAR', 'period_year'], ['CUSTOM', 'period_custom'],
]
const asDate = (d: string) => new Date(d + 'T12:00:00Z')

function periodLabel(p: Period): string {
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(), { ...o, timeZone: 'UTC' })
  if (p.kind === 'MONTH') { const s = f({ month: 'long', year: 'numeric' }).format(asDate(p.from)); return s[0].toUpperCase() + s.slice(1) }
  if (p.kind === 'YEAR') return p.from.slice(0, 4)
  const d = f({ day: 'numeric', month: 'short' })
  return `${d.format(asDate(p.from))} – ${d.format(asDate(p.to))}`
}

function Block({ title, children, action }: { title: string; children: ComponentChildren; action?: ComponentChildren }) {
  return (
    <section class="card stat-block">
      <div class="stat-title"><span>{title}</span>{action}</div>
      {children}
    </section>
  )
}

/** One series of columns: one hue, rounded tops on a baseline; tap a column to see its value. */
function Columns({ data, currency, label }: { data: { label: string; amount: number }[]; currency: string; label: string }) {
  const [sel, setSel] = useState<number | null>(null)
  const max = Math.max(1, ...data.map((d) => d.amount))
  const every = data.length > 16 ? 5 : 1
  return (
    <div class="columns" role="img" aria-label={label}>
      <div class="col-tip">{sel != null && data[sel] ? <>{data[sel].label}: <Amount value={data[sel].amount} currency={currency} /></> : ' '}</div>
      <div class="col-plot">
        {data.map((d, i) => (
          <button class={'col' + (sel === i ? ' on' : '')} title={`${d.label}: ${formatMoney(d.amount, currency)}`} onClick={() => setSel(sel === i ? null : i)}>
            <span class="bar" style={{ height: d.amount > 0 ? `max(3px, ${(d.amount / max) * 100}%)` : 0 }} />
          </button>
        ))}
      </div>
      <div class="col-labels">{data.map((d, i) => <span>{i % every === 0 ? d.label : ''}</span>)}</div>
    </div>
  )
}

function ShareRow({ icon, color, name, amount, currency, fraction, sub, onClick }: {
  icon: string | null; color: number | null; name: string; amount: number; currency: string; fraction: number; sub?: ComponentChildren; onClick?: () => void
}) {
  const inner = (
    <>
      <span class="round-icon" style={{ background: argb(color, 0.3) }}>{icon ?? '•'}</span>
      <span class="main">
        <span class="share-head"><span class="share-name">{name}</span><Amount value={amount} currency={currency} /></span>
        {sub && <span class="sub">{sub}</span>}
        <span class="share-track"><span class="share-fill" style={{ width: `${Math.max(0, Math.min(1, fraction)) * 100}%` }} /></span>
      </span>
      {onClick && <span class="muted chevron">›</span>}
    </>
  )
  return onClick ? <button class="share-row" onClick={onClick}>{inner}</button> : <div class="share-row">{inner}</div>
}

/** Day of week × hour, one hue in 5 steps with a legend; tap a cell for its sum. Recurring expenses left out. */
function Heatmap({ grid, currency, days }: { grid: number[][]; currency: string; days: string[] }) {
  const [sel, setSel] = useState<[number, number] | null>(null)
  const max = Math.max(0, ...grid.flat())
  const steps = [0.2, 0.38, 0.56, 0.78, 1]
  const step = (v: number) => (v <= 0 || max <= 0 ? -1 : Math.min(steps.length - 1, Math.floor(((v * steps.length) - 1) / max)))
  const fill = (s: number) => (s < 0 ? 'var(--c-highest)' : `color-mix(in srgb, var(--primary) ${Math.round(steps[s] * 100)}%, var(--c))`)
  return (
    <div>
      <div class="col-tip">{sel ? <>{days[sel[0]]} {String(sel[1]).padStart(2, '0')}:00 · <Amount value={grid[sel[0]][sel[1]]} currency={currency} /></> : ' '}</div>
      <div class="heat">
        {grid.map((row, d) => (
          <div class="heat-row">
            <span class="heat-day">{days[d]}</span>
            {row.map((v, h) => (
              <button class={'heat-cell' + (sel && sel[0] === d && sel[1] === h ? ' on' : '')} title={`${days[d]} ${h}:00`}
                style={{ background: fill(step(v)) }} onClick={() => setSel(sel && sel[0] === d && sel[1] === h ? null : [d, h])} />
            ))}
          </div>
        ))}
        <div class="heat-row"><span class="heat-day" />{Array.from({ length: 24 }, (_, h) => <span class="heat-hour">{h % 6 === 0 ? h : ''}</span>)}</div>
      </div>
      <div class="heat-legend">
        <span>{t('heat_less')}</span>
        {steps.map((_, i) => <span class="heat-cell" style={{ background: fill(i) }} />)}
        <span>{t('heat_more')}</span>
      </div>
    </div>
  )
}

export function Stats() {
  const version = useDb()
  const today = dayKey(Date.now())
  const [period, setPeriod] = useState<Period>(() => periodOf('MONTH', today))
  const [drill, setDrill] = useState<number | null>(null)
  const [byAmount, setByAmount] = useState(false)
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null)
  const currency = mainCurrency()
  const lang = prefs.lang
  const fmtW = new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' })
  const weekdayName = (n: number) => fmtW.format(asDate(`2026-11-${22 + n}`)) // 23 Nov 2026 is a Monday
  const monthName = (m: number) => new Intl.DateTimeFormat(locale(), { month: 'short', timeZone: 'UTC' }).format(asDate(`2026-${String(m).padStart(2, '0')}-15`))
  const categories = all<CategoryInfo>('SELECT id, name, icon, color, parentId FROM categories')
  const s = useMemo(() => computeStats({
    items: statItems(), period, currency, converter: converter(), categories,
    accounts: allAccounts().map((a) => ({ id: a.id, name: a.name, icon: a.icon, color: a.color })),
    recurring: recurringList(), drillCategory: drill, today, monthLabel: monthName, weekdayLabel: weekdayName,
  }), [period, drill, currency, version, lang])
  const canGoNext = nextPeriod(period).from <= today
  const pct = s.previousTotal > 0 ? Math.round((s.total - s.previousTotal) * 100 / s.previousTotal) : null
  const catTotal = s.categories.reduce((a, c) => a + Math.max(0, c.amount), 0) || 1
  const drilled = drill != null ? categories.find((c) => c.id === drill) : null
  const top = byAmount ? s.topByAmount : s.topByCount
  const accTotal = s.accounts.reduce((a, c) => a + Math.max(0, c.amount), 0) || 1
  const payTotal = s.cashVsCard.reduce((a, [, v]) => a + Math.max(0, v), 0) || 1
  const empty = s.receipts === 0

  return (
    <>
      <TopBar title={t('stats')} backButton={false}><PrivacyButton /></TopBar>
      <main class="content with-bar">
        <div class="segmented" style={{ marginBottom: 10 }}>
          {KINDS.map(([k, label]) => (
            <button class={period.kind === k ? 'on' : ''} onClick={() => {
              if (k === 'CUSTOM') setCustom({ from: period.from, to: period.to < today ? period.to : today })
              else { setPeriod(periodOf(k, today)); setDrill(null) }
            }}>{t(label)}</button>
          ))}
        </div>
        <div class="period-nav">
          <button class="icon-btn" aria-label={t('previous_period')} onClick={() => { setPeriod(previousPeriod(period)); setDrill(null) }}>‹</button>
          <span>{periodLabel(period)}</span>
          <button class="icon-btn" aria-label={t('next_period')} disabled={!canGoNext} onClick={() => { setPeriod(nextPeriod(period)); setDrill(null) }}>›</button>
        </div>

        <div class="month-card">
          <div class="total"><Amount value={s.total} currency={currency} /></div>
          {pct != null && <div class="small">{pct > 0 ? t('vs_previous_more', pct) : pct < 0 ? t('vs_previous_less', -pct) : t('vs_previous_same')}</div>}
          <div class="mini-stats">
            <span><span class="small">{t('per_day')}</span><Amount value={s.dailyAverage} currency={currency} /></span>
            <span><span class="small">{t('receipts')}</span>{s.receipts}</span>
            {s.forecast != null && <span><span class="small">{t('on_pace')}</span><Amount value={s.forecast} currency={currency} /></span>}
          </div>
          {s.incomplete && <div class="small">{t('rates_missing')}</div>}
          {period.kind === 'MONTH' && !empty && <button class="text-btn" style={{ padding: '6px 0', color: 'inherit' }}
            onClick={() => navigate(period.from.slice(0, 7) === today.slice(0, 7) ? '/' : '/history/' + period.from.slice(0, 7))}>{t('see_expenses')}</button>}
        </div>

        {empty ? <p class="muted center">{t('no_expenses_period')}</p> : (
          <>
            <Block title={t('over_time')}><Columns data={s.buckets} currency={currency} label={t('over_time')} /></Block>

            <Block title={drilled ? drilled.name : t('by_category')} action={drilled && <span><button class="text-btn" onClick={() => navigate(`/category/${drilled.id}?from=${period.from}&to=${period.to}`)}>{t('see_expenses')}</button><button class="text-btn" onClick={() => setDrill(null)}>‹ {t('all_categories')}</button></span>}>
              {s.categories.map((c) => (
                <ShareRow icon={c.icon} color={c.color} name={c.name || t('uncategorized')} amount={c.amount} currency={currency}
                  fraction={c.amount / catTotal} sub={`${Math.round(c.amount * 100 / catTotal)}%`}
                  onClick={c.hasChildren && c.key != null && drill == null ? () => setDrill(c.key) : () => navigate(`/category/${c.key ?? 'none'}?from=${period.from}&to=${period.to}`)} />
              ))}
            </Block>

            {top.length > 0 && (
              <Block title={t('what_you_buy')} action={
                <span class="segmented small-seg">
                  <button class={!byAmount ? 'on' : ''} onClick={() => setByAmount(false)}>{t('most_often')}</button>
                  <button class={byAmount ? 'on' : ''} onClick={() => setByAmount(true)}>{t('most_spent')}</button>
                </span>}>
                {top.map((it) => (
                  <ShareRow icon={it.icon} color={it.color} name={it.name} amount={it.amount} currency={currency} fraction={it.amount / Math.max(1, top[0].amount)}
                    sub={<>{t('times_n', it.count)}{it.priceChangePct != null && it.priceChangePct !== 0 && ' · ' + (it.priceChangePct > 0 ? t('price_up', it.priceChangePct) : t('price_down', -it.priceChangePct))}</>} />
                ))}
              </Block>
            )}

            {s.shops.length > 0 && (
              <Block title={t('shops')}>
                {s.shops.map((sh) => (
                  <ShareRow icon="🏪" color={null} name={sh.name} amount={sh.amount} currency={currency} fraction={sh.amount / Math.max(1, s.shops[0].amount)}
                    sub={<>{t('visits_n', sh.visits)} · <Amount value={sh.average} currency={currency} /></>} />
                ))}
              </Block>
            )}

            <Block title={t('by_account')}>
              {s.accounts.map((a) => <ShareRow icon={a.icon} color={a.color} name={a.name || t('no_account')} amount={a.amount} currency={currency} fraction={a.amount / accTotal} />)}
              <div class="stat-sub">{t('cash_vs_card')}</div>
              {s.cashVsCard.map(([k, v]) => (
                <ShareRow icon={k === 'CASH' ? '💵' : k === 'CARD' ? '💳' : '🧾'} color={null} name={t(k === 'CASH' ? 'pay_cash_t' : k === 'CARD' ? 'pay_card_t' : 'pay_other_t')}
                  amount={v} currency={currency} fraction={v / payTotal} />
              ))}
            </Block>

            <Block title={t('by_weekday')}>
              <Columns data={s.weekdays.map((v, i) => ({ label: weekdayName(i + 1), amount: v }))} currency={currency} label={t('by_weekday')} />
            </Block>
            <Block title={t('when_you_spend')}><Heatmap grid={s.weekHours} currency={currency} days={[1, 2, 3, 4, 5, 6, 7].map(weekdayName)} /></Block>

            <div class="facts">
              <button class="card fact" onClick={() => navigate('/recurring')}>
                <span class="fact-emoji">🔁</span><span class="small muted">{t('subscriptions_month')}</span>
                <Amount value={s.subscriptionsMonthly} currency={currency} />
                <span class="small muted">{t('per_year_value', formatMoney(s.subscriptionsMonthly * 12, currency))}</span>
              </button>
              <div class="card fact">
                <span class="fact-emoji">🧾</span><span class="small muted">{t('vat_paid')}</span>
                <Amount value={s.vat} currency={currency} />
              </div>
            </div>
            {s.uncategorizedAmount > 0 && s.total > 0 && (
              <button class="card fact wide" onClick={() => navigate('/uncategorized')}>
                🏷️ {t('uncategorized_share', Math.round(s.uncategorizedAmount * 100 / s.total))} ›
              </button>
            )}

            <Block title={t('biggest')}>
              {s.biggest.map((b) => (
                <button class="list-item" onClick={() => navigate('/receipt/' + b.receiptId)}>
                  <span class="main"><div>{b.title}</div>
                    <div class="sub">{new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: ZONE }).format(new Date(b.at))}</div></span>
                  <Amount value={b.amount} currency={currency} />
                </button>
              ))}
            </Block>
          </>
        )}
      </main>
      {custom && (
        <Dialog title={t('period_custom')} onClose={() => setCustom(null)} actions={<>
          <button class="text-btn" onClick={() => setCustom(null)}>{t('cancel')}</button>
          <button class="text-btn" disabled={!custom.from || !custom.to || custom.from > custom.to} onClick={() => {
            setPeriod({ kind: 'CUSTOM', from: custom.from, to: custom.to }); setDrill(null); setCustom(null)
          }}>OK</button>
        </>}>
          <div class="inline">
            <label class="field"><span>{t('from_date')}</span><input class="input" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: (e.target as HTMLInputElement).value })} /></label>
            <label class="field"><span>{t('to_date')}</span><input class="input" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: (e.target as HTMLInputElement).value })} /></label>
          </div>
        </Dialog>
      )}
    </>
  )
}
