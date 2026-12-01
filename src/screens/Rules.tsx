import { useState } from 'preact/hooks'
import { TopBar, Dialog } from '../components'
import { CategoryPicker } from '../CategoryPicker'
import { rules, deleteRule, setRuleCategory, type Rule } from '../lib/repo'
import { t } from '../lib/i18n'
import { useDb } from '../lib/ui'

/** My rules "product name → category": tap to change the category, 🗑 to delete (Android: RulesScreen). */
export function Rules() {
  useDb()
  const list = rules()
  const [editing, setEditing] = useState<Rule | null>(null)
  const [deleting, setDeleting] = useState<Rule | null>(null)
  const name = (r: Rule) => (r.pattern.startsWith('wallet:') ? '💳 ' + r.pattern.slice(7) : r.pattern)
  return (
    <>
      <TopBar title={t('rules')} />
      <main class="content">
        <p class="muted small">{t('rules_hint')}</p>
        {list.length === 0 && <p class="muted center">{t('rules_empty')}</p>}
        {list.length > 0 && (
          <div class="group">
            {list.map((r) => (
              <div class="list-item">
                <button class="main plain" onClick={() => setEditing(r)}>
                  <div>{name(r)}</div>
                  <div class="sub">→ {r.categoryIcon ?? ''} {r.parentName ? r.parentName + ' › ' : ''}{r.categoryName ?? '?'}</div>
                </button>
                <button class="icon-btn" aria-label={t('delete')} onClick={() => setDeleting(r)}>🗑️</button>
              </div>
            ))}
          </div>
        )}
      </main>
      {editing && (
        <Dialog title={name(editing)} onClose={() => setEditing(null)} actions={<button class="text-btn" onClick={() => setEditing(null)}>{t('cancel')}</button>}>
          <div style={{ maxHeight: '60vh', overflow: 'auto' }}>
            <CategoryPicker value={editing.categoryId} selectOnOpen={false} create onChange={(v) => {
              if (typeof v === 'number') { setRuleCategory(editing.id, v); setEditing(null) }
            }} />
          </div>
        </Dialog>
      )}
      {deleting && (
        <Dialog onClose={() => setDeleting(null)} actions={<>
          <button class="text-btn" onClick={() => setDeleting(null)}>{t('cancel')}</button>
          <button class="text-btn" style={{ color: 'var(--error)' }} onClick={() => { deleteRule(deleting.id); setDeleting(null) }}>{t('delete')}</button>
        </>}>{t('rule_delete', name(deleting))}</Dialog>
      )}
    </>
  )
}
