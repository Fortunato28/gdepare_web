import { TopBar } from '../components'
import { trash } from '../lib/repo'
import { t } from '../lib/i18n'
import { useDb } from '../lib/ui'
import { ExpenseRow } from './Home'

export function Trash() {
  useDb()
  const rows = trash()
  return (
    <>
      <TopBar title={t('trash')} />
      <main class="content">
        {rows.length === 0 ? <p class="muted center">{t('trash_empty')}</p> : <div class="day-card">{rows.map((r) => <ExpenseRow r={r} />)}</div>}
      </main>
    </>
  )
}
