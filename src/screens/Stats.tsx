import { TopBar, PrivacyButton } from '../components'
import { t } from '../lib/i18n'

export function Stats() {
  return (
    <>
      <TopBar title={t('stats')} backButton={false}><PrivacyButton /></TopBar>
      <main class="content with-bar"><p class="muted center">{t('coming_soon')}</p></main>
    </>
  )
}
