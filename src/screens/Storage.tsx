import { useEffect, useState } from 'preact/hooks'
import { TopBar } from '../components'
import { t } from '../lib/i18n'
import { idb } from '../lib/idb'
import { navigate } from '../lib/ui'
import { MenuRow, Group } from './Settings'

export const fmtSize = (b: number) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB')

interface Usage { db: number; photos: number; photoBytes: number; quota: number | null; persisted: boolean }

/** Space used (Android: Settings → Storage). Photos are never deleted here. */
export function Storage() {
  const [u, setU] = useState<Usage | null>(null)
  useEffect(() => {
    void (async () => {
      const db = (await idb.get<Uint8Array>('kv', 'finance.db'))?.length ?? 0
      let photos = 0
      let photoBytes = 0
      for (const k of await idb.keys('photos')) {
        const b = await idb.get<Uint8Array>('photos', k)
        if (b) { photos++; photoBytes += b.length }
      }
      const est = await navigator.storage?.estimate?.().catch(() => null)
      const persisted = (await navigator.storage?.persisted?.().catch(() => false)) ?? false
      setU({ db, photos, photoBytes, quota: est?.quota ?? null, persisted })
    })()
  }, [])
  return (
    <>
      <TopBar title={t('storage')} />
      <main class="content">
        {!u ? <div class="progress" /> : (
          <>
            <div class="card">
              <div style={{ fontSize: 20, fontWeight: 600 }}>{t('storage_total', fmtSize(u.db + u.photoBytes))}</div>
              <table class="items"><tbody>
                <tr><td>{t('storage_db')}</td><td style={{ textAlign: 'right' }}>{fmtSize(u.db)}</td></tr>
                <tr><td>{t('storage_photos')}</td><td style={{ textAlign: 'right' }}>{t('storage_photos_n', u.photos, fmtSize(u.photoBytes))}</td></tr>
              </tbody></table>
              {u.quota != null && <p class="muted small">{t('storage_quota', fmtSize(u.quota))}</p>}
            </div>
            <p class="small muted">⚠️ {t('storage_warning')}{u.persisted ? ' ' + t('storage_persisted') : ''}</p>
            <Group>
              <MenuRow emoji="📦" color={0xFF5C6BC0} title={t('export_restore')} sub={t('export_sub')} onClick={() => navigate('/backup')} />
            </Group>
          </>
        )}
      </main>
    </>
  )
}
