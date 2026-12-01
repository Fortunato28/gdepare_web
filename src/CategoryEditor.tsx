import { useState } from 'preact/hooks'
import { Dialog } from './components'
import { addCategory, updateCategory, allCategories, setCategoryArchived, deleteCategory, type Category } from './lib/repo'
import { t } from './lib/i18n'
import { argb } from './lib/ui'
import { ICONS, COLORS } from './screens/Categories'

export interface Editing { id: number | null; name: string; icon: string; color: number | null; parentId: number | null; archived?: boolean }

/** New or existing category: name, where, icon, colour; archive and delete (Android: category editor, stage 22 dialog). */
export function CategoryEditor({ initial, onClose, onSaved, allowParent = true }: {
  initial: Editing; onClose: () => void; onSaved?: (id: number) => void; allowParent?: boolean
}) {
  const [edit, setEdit] = useState(initial)
  const [error, setError] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const all = allCategories()
  const top = all.filter((c) => c.parentId == null && c.archived === 0)
  const self = edit.id != null ? all.find((c) => c.id === edit.id) : undefined
  const hasSubs = self != null && all.some((c) => c.parentId === self.id)
  const other = all.find((c) => c.stableKey === 'other')
  const targets = all.filter((c) => c.id !== self?.id && c.parentId !== self?.id && c.archived === 0)
  const [moveTo, setMoveTo] = useState<number | null>(self?.parentId ?? other?.id ?? targets[0]?.id ?? null)

  const save = () => {
    if (!edit.name.trim()) { setError(true); return }
    let id = edit.id
    if (id == null) id = addCategory(edit.name.trim(), edit.parentId, edit.icon || null, edit.color)
    else {
      updateCategory(id, edit.name.trim(), edit.icon || null, edit.color)
      if (self && !!self.archived !== !!edit.archived) setCategoryArchived(id, !!edit.archived)
    }
    onSaved?.(id)
    onClose()
  }

  if (deleting && self) {
    const label = (c: Category) => { const p = c.parentId != null ? all.find((x) => x.id === c.parentId) : undefined; return `${c.icon ?? ''} ${p ? p.name + ' › ' : ''}${c.name}` }
    return (
      <Dialog title={t('delete_category_title', self.name)} onClose={() => setDeleting(false)} actions={<>
        <button class="text-btn" onClick={() => setDeleting(false)}>{t('cancel')}</button>
        {!hasSubs && moveTo != null && <button class="text-btn" style={{ color: 'var(--error)' }} onClick={() => { deleteCategory(self.id, moveTo); onClose() }}>{t('delete')}</button>}
      </>}>
        {hasSubs ? <p>{t('delete_category_has_subs')}</p> : (
          <>
            <p>{t('delete_category_move')}</p>
            <select class="input" value={moveTo ?? ''} onChange={(e) => setMoveTo(Number((e.target as HTMLSelectElement).value))}>
              {targets.map((c) => <option value={c.id}>{label(c)}</option>)}
            </select>
          </>
        )}
      </Dialog>
    )
  }

  return (
    <Dialog title={edit.id == null ? t('new_category') : edit.name} onClose={onClose} actions={<>
      {self && <button class="text-btn" style={{ color: 'var(--error)', marginRight: 'auto' }} onClick={() => setDeleting(true)}>{t('delete')}</button>}
      <button class="text-btn" onClick={onClose}>{t('cancel')}</button>
      <button class="text-btn" onClick={save}>{edit.id == null ? t('create') : t('save')}</button>
    </>}>
      <div style={{ maxHeight: '65vh', overflow: 'auto' }}>
        <input class={'input' + (error && !edit.name.trim() ? ' error' : '')} value={edit.name} placeholder={t('name')} autoFocus
          onInput={(e) => setEdit({ ...edit, name: e.currentTarget.value })} onKeyDown={(e) => e.key === 'Enter' && save()} />
        {edit.id == null && allowParent && (
          <label class="field"><span>{t('inside')}</span>
            <select class="input" value={edit.parentId ?? ''} onChange={(e) => {
              const parentId = e.currentTarget.value ? Number(e.currentTarget.value) : null
              const parent = top.find((c) => c.id === parentId)
              setEdit({ ...edit, parentId, color: parent?.color ?? edit.color })
            }}>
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
        {self && (
          <label class="radio-row"><input type="checkbox" checked={!!edit.archived} onChange={(e) => setEdit({ ...edit, archived: (e.target as HTMLInputElement).checked })} />
            <span><div>{t('archive_category')}</div><div class="sub">{t('archive_category_hint')}</div></span></label>
        )}
      </div>
    </Dialog>
  )
}
