import { TopBar } from '../components'
import { t } from '../lib/i18n'
import { APP_VERSION } from '../lib/backup'
import { prefs } from '../lib/prefs'
import { navigate } from '../lib/ui'

export function About() {
  return (
    <>
      <TopBar title={t('about')} />
      <main class="content">
        <div class="card center">
          <img src="./icons/icon.svg" alt="" style={{ width: 88, height: 88, borderRadius: 22 }} />
          <h2 style={{ margin: '8px 0 0', color: 'var(--primary)' }}>GdePare</h2>
          <div class="muted small">{t('by')} · {t('version', APP_VERSION)}</div>
        </div>
        <div class="card"><p>{t('about_text')}</p><p>{t('about_data')}</p><p class="small muted">{t('install_ios')}</p></div>
        <p class="center"><button class="btn outline" onClick={() => { prefs.introShown = false; navigate('/') }}>{t('show_tips')}</button></p>
        <div class="card"><a href="https://github.com/Fortunato28/gdepare_web" target="_blank" rel="noopener">{t('source_code')}</a> · MIT</div>
      </main>
    </>
  )
}
