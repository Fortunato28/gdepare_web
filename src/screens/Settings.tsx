import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { TopBar, Dialog } from '../components'
import { t, type Lang } from '../lib/i18n'
import { prefs, type LangPref, type ThemePref } from '../lib/prefs'
import { navigate, argb } from '../lib/ui'

const LANGS: [LangPref, string][] = [['system', ''], ['en', 'English'], ['ru', 'Русский'], ['sr', 'Српски'], ['sr_latn' as Lang, 'Srpski']]

// The same groups, icons and colours as Android's Settings.
export function Group({ children }: { children: ComponentChildren }) {
  return <div class="group">{children}</div>
}

export function RowIcon({ emoji, color }: { emoji: string; color: number }) {
  return <span class="round-icon" style={{ background: argb(color, 0.3) }}>{emoji}</span>
}

export function MenuRow({ emoji, color, title, sub, onClick }: { emoji: string; color: number; title: string; sub?: string | null; onClick: () => void }) {
  return (
    <button class="list-item" onClick={onClick}>
      <RowIcon emoji={emoji} color={color} />
      <span class="main"><div>{title}</div>{sub && <div class="sub">{sub}</div>}</span>
      <span class="muted chevron">›</span>
    </button>
  )
}

export function SwitchRow({ emoji, color, title, sub, checked, onChange }: { emoji: string; color: number; title: string; sub: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="list-item">
      <RowIcon emoji={emoji} color={color} />
      <span class="main"><div>{title}</div><div class="sub">{sub}</div></span>
      <input type="checkbox" class="switch" role="switch" checked={checked} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
    </label>
  )
}

function Choice<T>({ title, options, value, onPick, onClose }: { title: string; options: [T, string, string?][]; value: T; onPick: (v: T) => void; onClose: () => void }) {
  return (
    <Dialog title={title} onClose={onClose} actions={<button class="text-btn" onClick={onClose}>{t('cancel')}</button>}>
      {options.map(([v, label, hint]) => (
        <label class="radio-row">
          <input type="radio" checked={v === value} onChange={() => { onPick(v); onClose() }} />
          <span><div>{label}</div>{hint && <div class="sub">{hint}</div>}</span>
        </label>
      ))}
    </Dialog>
  )
}

const sizeLabel = (v: number) => Math.round(v * 100) + '%'

function SizeDialog({ onClose }: { onClose: () => void }) {
  const [v, setV] = useState(prefs.uiScale)
  return (
    <Dialog title={`${t('display_size')} · ${sizeLabel(v)}`} onClose={onClose} actions={<>
      <button class="text-btn" onClick={() => { setV(1); prefs.uiScale = 1 }}>{t('size_default')}</button>
      <button class="text-btn" onClick={onClose}>{t('done')}</button>
    </>}>
      <p class="muted small">{t('display_size_hint')}</p>
      <input type="range" class="slider" min={75} max={140} step={5} value={Math.round(v * 100)} aria-label={t('display_size')}
        onInput={(e) => setV(Number((e.target as HTMLInputElement).value) / 100)}
        onChange={(e) => { prefs.uiScale = Number((e.target as HTMLInputElement).value) / 100 }} />
      <div class="card low" style={{ fontSize: 16 * v / prefs.uiScale }}>{t('display_size_sample')}</div>
    </Dialog>
  )
}

export function Settings() {
  const [dialog, setDialog] = useState<'start' | 'buttons' | 'lang' | 'theme' | 'size' | null>(null)
  const close = () => setDialog(null)
  const themes: [ThemePref, string][] = [['system', t('theme_system')], ['dark', t('theme_dark')], ['light', t('theme_light')]]
  const langs: [LangPref, string][] = LANGS.map(([v, l]) => [v, l || t('lang_system')])
  const buttons = prefs.showAddButton && prefs.showGalleryButton ? 'manual_addition_both'
    : prefs.showAddButton ? 'manual_addition_plus' : prefs.showGalleryButton ? 'manual_addition_gallery' : 'manual_addition_none'
  return (
    <>
      <TopBar title={t('settings')} />
      <main class="content">
        <Group>
          <MenuRow emoji="🚀" color={0xFF5C6BC0} title={t('start_screen')} sub={t(prefs.startOnCamera ? 'start_camera' : 'start_expenses')} onClick={() => setDialog('start')} />
          <MenuRow emoji="➕" color={0xFF8D6E63} title={t('manual_addition')} sub={t(buttons)} onClick={() => setDialog('buttons')} />
          <MenuRow emoji="🌐" color={0xFF26A69A} title={t('language')} sub={langs.find(([v]) => v === prefs.lang)?.[1]} onClick={() => setDialog('lang')} />
          <MenuRow emoji="🌗" color={0xFF78909C} title={t('theme')} sub={themes.find(([v]) => v === prefs.theme)?.[1]} onClick={() => setDialog('theme')} />
          <MenuRow emoji="🔍" color={0xFF29B6F6} title={t('display_size')} sub={prefs.uiScale === 1 ? t('size_default') : sizeLabel(prefs.uiScale)} onClick={() => setDialog('size')} />
        </Group>
        <Group>
          <MenuRow emoji="🏷️" color={0xFF66BB6A} title={t('categories')} sub={t('categories_sub')} onClick={() => navigate('/categories')} />
          <MenuRow emoji="📐" color={0xFF26A69A} title={t('rules')} sub={t('rules_sub')} onClick={() => navigate('/rules')} />
          <MenuRow emoji="✨" color={0xFFAB47BC} title={t('ai_title')} sub={t('ai_sub')} onClick={() => navigate('/ai')} />
        </Group>
        <Group>
          <MenuRow emoji="💱" color={0xFF42A5F5} title={t('currencies')} sub={t('currencies_sub')} onClick={() => navigate('/currencies')} />
          <MenuRow emoji="💾" color={0xFF8D6E63} title={t('storage')} sub={t('storage_sub')} onClick={() => navigate('/storage')} />
          <MenuRow emoji="📦" color={0xFF5C6BC0} title={t('export_restore')} sub={t('export_sub')} onClick={() => navigate('/backup')} />
        </Group>
        <Group>
          <MenuRow emoji="📣" color={0xFFFFA726} title={t('news')} sub={t('news_sub')} onClick={() => navigate('/news')} />
          <MenuRow emoji="💬" color={0xFFEC407A} title={t('feedback')} sub={t('feedback_sub')} onClick={() => navigate('/feedback')} />
          <MenuRow emoji="ℹ️" color={0xFF78909C} title={t('about')} onClick={() => navigate('/about')} />
        </Group>
      </main>
      {dialog === 'start' && (
        <Choice title={t('start_screen')} value={prefs.startOnCamera} onClose={close} onPick={(v) => { prefs.startOnCamera = v }}
          options={[[false, t('start_expenses'), t('start_expenses_hint')], [true, t('start_camera'), t('start_camera_hint')]]} />
      )}
      {dialog === 'lang' && <Choice title={t('language')} value={prefs.lang} options={langs} onClose={close} onPick={(v) => { prefs.lang = v }} />}
      {dialog === 'theme' && <Choice title={t('theme')} value={prefs.theme} options={themes} onClose={close} onPick={(v) => { prefs.theme = v }} />}
      {dialog === 'size' && <SizeDialog onClose={close} />}
      {dialog === 'buttons' && (
        <Dialog title={t('manual_addition')} onClose={close} actions={<button class="text-btn" onClick={close}>{t('done')}</button>}>
          <p class="muted small">{t('manual_addition_hint')}</p>
          <SwitchRow emoji="➕" color={0xFF8D6E63} title={t('button_manual')} sub={t('button_manual_sub')} checked={prefs.showAddButton} onChange={(v) => { prefs.showAddButton = v }} />
          <SwitchRow emoji="🖼️" color={0xFF26C6DA} title={t('button_gallery')} sub={t('button_gallery_sub')} checked={prefs.showGalleryButton} onChange={(v) => { prefs.showGalleryButton = v }} />
        </Dialog>
      )}
    </>
  )
}
