import { useState } from 'preact/hooks'
import { TopBar } from '../components'
import { allCategories, type Category } from '../lib/repo'
import { CategoryEditor, type Editing } from '../CategoryEditor'
import { t } from '../lib/i18n'
import { useDb, argb } from '../lib/ui'

export const ICONS = ['🛒', '🍽️', '☕', '🚌', '💊', '🏠', '👕', '🎬', '🛜', '📦', '🏋️', '🔑', '💡', '📱', '🩺', '💇', '📚', '✈️', '🎁', '🐾', '💻', '🧾',
  '🍺', '🍷', '🍕', '🍔', '🥩', '🐟', '🧀', '🍎', '🥦', '🥖', '🍫', '🥤', '🚕', '⛽', '🅿️', '🔧', '🧹', '🛋️', '🪴', '⚡', '💧', '🔥', '🦷', '💄', '🎮',
  '🎵', '⚽', '🎨', '👶', '💍', '🏦', '💸', '🎓', '🧸', '🚲', '🏖️', '🏨', '🎟️', '💐', '🍼', '🧴', '❤️']
export const COLORS = [0xFF66BB6A, 0xFF26C6DA, 0xFFFFA726, 0xFF42A5F5, 0xFFEF5350, 0xFF8D6E63, 0xFFAB47BC, 0xFFEC407A, 0xFF5C6BC0,
  0xFFD4E157, 0xFF78909C, 0xFF29B6F6, 0xFF7E57C2, 0xFFF48FB1, 0xFF4DB6AC, 0xFF26A69A, 0xFFFF7043, 0xFFA1887F, 0xFF9E9E9E]
  .map((c) => c >>> 0) // stored like Android: a positive ARGB number


export function Categories({ open }: { open: string | null }) {
  useDb()
  const all = allCategories()
  const [expanded, setExpanded] = useState<number | null>(open ? Number(open) : null)
  const [edit, setEdit] = useState<Editing | null>(null)
  const top = all.filter((c) => c.parentId == null)
  const subs = (id: number) => all.filter((c) => c.parentId === id)
  const startEdit = (c: Category) => setEdit({ id: c.id, name: c.name, icon: c.icon ?? '', color: c.color, parentId: c.parentId, archived: !!c.archived })

  return (
    <>
      <TopBar title={t('categories')}>
        <button class="text-btn" onClick={() => setEdit({ id: null, name: '', icon: '📦', color: COLORS[0], parentId: null })}>＋</button>
      </TopBar>
      <main class="content">
        {top.map((c) => (
          <div class="card low" style={{ padding: '4px 10px' }}>
            <div class="list-item">
              <span class="cat-dot" style={{ background: argb(c.color, 0.3) }} onClick={() => startEdit(c)}>{c.icon}</span>
              <span class="main" onClick={() => setExpanded(expanded === c.id ? null : c.id)}>
                <div style={{ opacity: c.archived ? 0.5 : 1 }}>{c.name}{c.archived ? ' · ' + t('archived') : ''}</div>{subs(c.id).length > 0 && <div class="sub">{subs(c.id).map((s) => s.name).join(', ')}</div>}
              </span>
              <button class="icon-btn" onClick={() => startEdit(c)}>✏️</button>
            </div>
            {expanded === c.id && (
              <div style={{ paddingLeft: 30 }}>
                {subs(c.id).map((s) => (
                  <button class="list-item" onClick={() => startEdit(s)}>
                    <span class="round-icon" style={{ background: argb(s.color, 0.3) }}>{s.icon}</span><span class="main">{s.name}</span><span>✏️</span>
                  </button>
                ))}
                <button class="list-item" onClick={() => setEdit({ id: null, name: '', icon: c.icon ?? '📦', color: c.color, parentId: c.id })}>
                  <span class="round-icon">＋</span><span class="main">{t('new_category')}</span>
                </button>
              </div>
            )}
          </div>
        ))}
      </main>
      {edit && <CategoryEditor key={String(edit.id)} initial={edit} onClose={() => setEdit(null)} />}
    </>
  )
}
