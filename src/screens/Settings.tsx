import { TopBar } from '../components'
import { t, type Lang } from '../lib/i18n'
import { prefs, type LangPref, type ThemePref } from '../lib/prefs'
import { navigate } from '../lib/ui'

const LANGS: [LangPref, string][] = [['system', ''], ['en', 'English'], ['ru', 'Русский'], ['sr', 'Српски'], ['sr_latn' as Lang, 'Srpski']]

function Item({ icon, title, sub, to }: { icon: string; title: string; sub?: string; to: string }) {
  return (
    <button class="list-item" onClick={() => navigate(to)}>
      <span class="round-icon">{icon}</span>
      <span class="main"><div>{title}</div>{sub && <div class="sub">{sub}</div>}</span>
      <span class="muted">›</span>
    </button>
  )
}

export function Settings() {
  const themes: [ThemePref, string][] = [['system', t('theme_system')], ['dark', t('theme_dark')], ['light', t('theme_light')]]
  return (
    <>
      <TopBar title={t('settings')} />
      <main class="content">
        <div class="card">
          <div class="muted small" style={{ marginBottom: 8 }}>🌐 {t('language')}</div>
          <div class="segmented">
            {LANGS.map(([v, label]) => <button class={prefs.lang === v ? 'on' : ''} onClick={() => { prefs.lang = v }}>{label || t('lang_system')}</button>)}
          </div>
          <div class="muted small" style={{ margin: '16px 0 8px' }}>🌗 {t('theme')}</div>
          <div class="segmented">
            {themes.map(([v, label]) => <button class={prefs.theme === v ? 'on' : ''} onClick={() => { prefs.theme = v }}>{label}</button>)}
          </div>
        </div>
        <div class="card">
          <Item icon="🏷️" title={t('categories')} sub={t('categories_sub')} to="/categories" />
          <Item icon="📦" title={t('export_restore')} sub={t('export_sub')} to="/backup" />
          <Item icon="🗑️" title={t('trash')} to="/trash" />
          <Item icon="ℹ️" title={t('about')} to="/about" />
        </div>
      </main>
    </>
  )
}
