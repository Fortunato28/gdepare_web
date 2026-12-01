import { useState } from 'preact/hooks'
import { TopBar, PrivacyButton, Amount, Dialog } from '../components'
import { CategoryPicker } from '../CategoryPicker'
import { uncategorizedCount, uncategorizedNames, categorizeName, problemReceipts, type UncategorizedName } from '../lib/repo'
import { t } from '../lib/i18n'
import { useDb, navigate } from '../lib/ui'
import { ExpenseRow } from './Home'
import { unreadNews } from '../lib/news'

/** Badge on the Inbox tab: everything that needs attention. */
export function inboxCount(): number {
  return (uncategorizedCount() > 0 ? 1 : 0) + problemReceipts().length + unreadNews()
}

/** Everything that needs my attention, in one place (Android: InboxScreen). Card payments: not on the web. */
export function Inbox() {
  useDb()
  const unc = uncategorizedCount()
  const problems = problemReceipts()
  const news = unreadNews()
  return (
    <>
      <TopBar title={t('inbox')} backButton={false}>
        <PrivacyButton />
        <button class="icon-btn" aria-label={t('news')} onClick={() => navigate('/news')}>📣{news > 0 && <span class="dot" />}</button>
      </TopBar>
      <main class="content with-bar">
        {unc === 0 && problems.length === 0 && news === 0 && <p class="muted center" style={{ marginTop: 40 }}>{t('inbox_empty')}</p>}
        {news > 0 && (
          <div class="group">
            <button class="list-item" onClick={() => navigate('/news')}>
              <span class="round-icon">📣</span>
              <span class="main"><div>{t('news_new', news)}</div></span><span class="muted chevron">›</span>
            </button>
          </div>
        )}
        {unc > 0 && (
          <div class="group">
            <button class="list-item" onClick={() => navigate('/uncategorized')}>
              <span class="round-icon">🏷️</span>
              <span class="main"><div>{t('inbox_uncategorized', unc)}</div><div class="sub">{t('inbox_uncategorized_hint')}</div></span>
              <span class="muted chevron">›</span>
            </button>
          </div>
        )}
        {problems.length > 0 && (
          <>
            <h3 class="section">{t('inbox_problems', problems.length)}</h3>
            <div class="day-card">{problems.map((r) => <ExpenseRow r={r} />)}</div>
          </>
        )}
      </main>
    </>
  )
}

/** Products without a category, grouped by name: one tap makes a rule for all of them (Android: UncategorizedScreen). */
export function Uncategorized() {
  useDb()
  const list = uncategorizedNames()
  const [picking, setPicking] = useState<UncategorizedName | null>(null)
  return (
    <>
      <TopBar title={t('uncategorized')}><PrivacyButton /></TopBar>
      <main class="content">
        {list.length === 0 ? <p class="muted center">{t('all_categorized')}</p> : (
          <div class="group">
            {list.map((n) => (
              <button class="list-item" onClick={() => setPicking(n)}>
                <span class="main"><div>{n.name}</div><div class="sub">{t('times_bought', n.count)}</div></span>
                <span><Amount value={n.total} currency={n.currency} /></span>
              </button>
            ))}
          </div>
        )}
      </main>
      {picking && (
        <Dialog title={picking.name} onClose={() => setPicking(null)} actions={<button class="text-btn" onClick={() => setPicking(null)}>{t('cancel')}</button>}>
          <p class="muted small">{t('rule_will_apply')}</p>
          <div style={{ maxHeight: '55vh', overflow: 'auto' }}>
            <CategoryPicker value={null} selectOnOpen={false} create onChange={(v) => {
              if (typeof v === 'number') { categorizeName(picking.normalizedName, v); setPicking(null) }
            }} />
          </div>
        </Dialog>
      )}
    </>
  )
}
