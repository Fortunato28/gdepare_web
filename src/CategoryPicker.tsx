import { useState } from 'preact/hooks'
import { categories, categoryUsage, type Category } from './lib/repo'
import { argb } from './lib/ui'
import { t } from './lib/i18n'
import { CategoryEditor } from './CategoryEditor'

/**
 * The Android category grid: top level by how often used; tapping a category with subcategories opens
 * them ("All …" first). [selectOnOpen]: opening a category already selects it (manual entry).
 */
export function CategoryPicker({ value, onChange, auto, selectOnOpen = true, create = false }: {
  value: number | 'auto' | null
  onChange: (v: number | 'auto') => void
  /** Show the "✨ Auto" tile first; its hint text. */
  auto?: { hint: string | null }
  selectOnOpen?: boolean
  /** "＋ New category" / "＋ New subcategory" tiles: create one without leaving, and choose it. */
  create?: boolean
}) {
  const all = categories()
  const usage = categoryUsage()
  const byId = new Map(all.map((c) => [c.id, c]))
  const selected = typeof value === 'number' ? byId.get(value) : undefined
  const [open, setOpen] = useState<number | null>(selected?.parentId ?? null)
  const [creating, setCreating] = useState<{ parentId: number | null } | null>(null)
  const top = all.filter((c) => c.parentId == null)
    .sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0) || a.position - b.position || a.id - b.id)
  const subs = (id: number) => all.filter((c) => c.parentId === id)

  const tile = (c: Category, label = c.name, onClick?: () => void) => (
    <button type="button" class={'cat-tile' + (value === c.id ? ' selected' : '')} onClick={onClick ?? (() => onChange(c.id))}>
      <span class="cat-dot" style={{ background: argb(c.color, 0.3) }}>{c.icon ?? '•'}</span>
      <span>{label}</span>
    </button>
  )

  const newTile = (label: string, parentId: number | null) => (
    <button type="button" class="cat-tile" onClick={() => setCreating({ parentId })}>
      <span class="cat-dot" style={{ background: 'var(--c-highest)' }}>＋</span><span>{label}</span>
    </button>
  )
  const parentOf = (id: number | null) => (id == null ? undefined : byId.get(id))
  const editor = creating && (
    <CategoryEditor allowParent={creating.parentId == null} onClose={() => setCreating(null)} onSaved={(id) => onChange(id)}
      initial={{ id: null, name: '', icon: parentOf(creating.parentId)?.icon ?? '📦', color: parentOf(creating.parentId)?.color ?? 0xFF66BB6A, parentId: creating.parentId }} />
  )

  if (open != null && byId.has(open)) {
    const parent = byId.get(open)!
    return (
      <div>
        <div class="cat-path">
          <button type="button" class="text-btn" onClick={() => setOpen(null)}>‹ {t('category')}</button>
          <span class="muted">{parent.icon} {parent.name}</span>
        </div>
        <div class="cat-grid">
          {tile(parent, `${t('all_of')}: ${parent.name}`)}
          {subs(open).map((c) => tile(c))}
          {create && newTile(t('new_subcategory'), open)}
        </div>
        {editor}
      </div>
    )
  }
  return (
    <div>
      <div class="cat-grid">
        {auto && (
          <button type="button" class={'cat-tile' + (value === 'auto' ? ' selected' : '')} onClick={() => onChange('auto')}>
            <span class="cat-dot" style={{ background: 'var(--c-highest)' }}>✨</span><span>{t('auto')}</span>
          </button>
        )}
        {top.map((c) => tile(c, c.name, () => {
          // With "＋ New subcategory" every category opens (as on Android), so a subcategory can be added anywhere.
          const opens = create || subs(c.id).length > 0
          if (!opens || selectOnOpen) onChange(c.id)
          if (opens) setOpen(c.id)
        }))}
        {create && newTile(t('new_category'), null)}
      </div>
      {editor}
      {auto && value === 'auto' && auto.hint && <p class="muted small">✨ {auto.hint}</p>}
    </div>
  )
}

export function categoryLabel(id: number | null): string | null {
  if (id == null) return null
  const all = categories()
  const c = all.find((x) => x.id === id)
  if (!c) return null
  const p = c.parentId == null ? null : all.find((x) => x.id === c.parentId)
  return p ? `${p.icon ?? ''} ${p.name} › ${c.name}` : `${c.icon ?? ''} ${c.name}`
}
