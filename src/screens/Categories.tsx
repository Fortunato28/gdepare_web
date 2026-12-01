import { useState } from 'preact/hooks'
import { TopBar, Dialog } from '../components'
import { categories, addCategory, updateCategory, type Category } from '../lib/repo'
import { t } from '../lib/i18n'
import { useDb, argb } from '../lib/ui'

export const ICONS = ['🛒', '🍽️', '☕', '🚌', '💊', '🏠', '👕', '🎬', '🛜', '📦', '🏋️', '🔑', '💡', '📱', '🩺', '💇', '📚', '✈️', '🎁', '🐾', '💻', '🧾',
  '🍺', '🍷', '🍕', '🍔', '🥩', '🐟', '🧀', '🍎', '🥦', '🥖', '🍫', '🥤', '🚕', '⛽', '🅿️', '🔧', '🧹', '🛋️', '🪴', '⚡', '💧', '🔥', '🦷', '💄', '🎮',
  '🎵', '⚽', '🎨', '👶', '💍', '🏦', '💸', '🎓', '🧸', '🚲', '🏖️', '🏨', '🎟️', '💐', '🍼', '🧴', '❤️']
export const COLORS = [0xFF66BB6A, 0xFF26C6DA, 0xFFFFA726, 0xFF42A5F5, 0xFFEF5350, 0xFF8D6E63, 0xFFAB47BC, 0xFFEC407A, 0xFF5C6BC0,
  0xFFD4E157, 0xFF78909C, 0xFF29B6F6, 0xFF7E57C2, 0xFFF48FB1, 0xFF4DB6AC, 0xFF26A69A, 0xFFFF7043, 0xFFA1887F, 0xFF9E9E9E]
  .map((c) => c >>> 0) // stored like Android: a positive ARGB number

interface Editing { id: number | null; name: string; icon: string; color: number | null; parentId: number | null }

export function Categories({ open }: { open: string | null }) {
  useDb()
  const all = categories()
  const [expanded, setExpanded] = useState<number | null>(open ? Number(open) : null)
  const [edit, setEdit] = useState<Editing | null>(null)
  const top = all.filter((c) => c.parentId == null)
  const subs = (id: number) => all.filter((c) => c.parentId === id)
  const startEdit = (c: Category) => setEdit({ id: c.id, name: c.name, icon: c.icon ?? '', color: c.color, parentId: c.parentId })

  const save = () => {
    if (!edit || !edit.name.trim()) return
    if (edit.id == null) addCategory(edit.name.trim(), edit.parentId, edit.icon || null, edit.color)
    else updateCategory(edit.id, edit.name.trim(), edit.icon || null, edit.color)
    setEdit(null)
  }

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
                <div>{c.name}</div>{subs(c.id).length > 0 && <div class="sub">{subs(c.id).map((s) => s.name).join(', ')}</div>}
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
      {edit && (
        <Dialog title={edit.id == null ? t('new_category') : edit.name} onClose={() => setEdit(null)} actions={<>
          <button class="text-btn" onClick={() => setEdit(null)}>{t('cancel')}</button>
          <button class="text-btn" onClick={save}>{edit.id == null ? t('create') : t('save')}</button>
        </>}>
          <input class="input" value={edit.name} placeholder={t('name')} autoFocus onInput={(e) => setEdit({ ...edit, name: e.currentTarget.value })}
            onKeyDown={(e) => e.key === 'Enter' && save()} />
          {edit.id == null && (
            <label class="field"><span>{t('inside')}</span>
              <select class="input" value={edit.parentId ?? ''} onChange={(e) => setEdit({ ...edit, parentId: e.currentTarget.value ? Number(e.currentTarget.value) : null })}>
                <option value="">{t('top_level')}</option>
                {top.map((c) => <option value={c.id}>{c.icon} {c.name}</option>)}
              </select>
            </label>
          )}
          <div class="muted small" style={{ margin: '10px 0 4px' }}>{t('icon')}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2, maxHeight: 150, overflow: 'auto' }}>
            {ICONS.map((i) => <button class="icon-btn" style={edit.icon === i ? { background: 'var(--c-highest)' } : undefined} onClick={() => setEdit({ ...edit, icon: i })}>{i}</button>)}
          </div>
          <div class="muted small" style={{ margin: '10px 0 4px' }}>{t('colour')}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {COLORS.map((c) => <button aria-label={t('colour')} style={{ width: 30, height: 30, borderRadius: 15, border: edit.color === c ? '3px solid var(--on-bg)' : 0, background: argb(c) }}
              onClick={() => setEdit({ ...edit, color: c })} />)}
          </div>
        </Dialog>
      )}
    </>
  )
}
