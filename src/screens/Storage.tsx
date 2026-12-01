import { useEffect, useState } from 'preact/hooks'
import { TopBar, Dialog } from '../components'
import { prefs } from '../lib/prefs'
import { cleanupCandidates, cleanUpPhotos } from '../lib/photoCleanup'
import { t } from '../lib/i18n'
import { idb } from '../lib/idb'
import { navigate } from '../lib/ui'
import { MenuRow, Group } from './Settings'

export const fmtSize = (b: number) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB')

interface Usage { db: number; photos: number; photoBytes: number; quota: number | null; persisted: boolean }

/** Space used (Android: Settings → Storage). Photos are never deleted here. */
export function Storage() {
  const [u, setU] = useState<Usage | null>(null)
  const [keep, setKeep] = useState(prefs.photoKeepMonths)
  const [confirm, setConfirm] = useState(false)
  const [done, setDone] = useState<number | null>(null)
  const [tick, setTick] = useState(0)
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
  }, [tick])
  const old = keep > 0 ? cleanupCandidates(keep).length : 0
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
            <div class="card">
              <div>{t('keep_photos')}</div>
              <div class="segmented" style={{ margin: '8px 0' }}>
                {[0, 1, 3, 6, 12].map((m) => <button class={keep === m ? 'on' : ''} onClick={() => { prefs.photoKeepMonths = m; setKeep(m) }}>{m === 0 ? t('keep_forever') : t('keep_months', m)}</button>)}
              </div>
              <p class="muted small">{t('keep_photos_hint')}</p>
              {keep > 0 && <button class="btn outline" disabled={old === 0} onClick={() => setConfirm(true)}>{t('clean_up_now')} ({old})</button>}
              {done != null && <p class="muted small">{t('photos_deleted', done)}</p>}
            </div>
            <p class="small muted">⚠️ {t('storage_warning')}{u.persisted ? ' ' + t('storage_persisted') : ''}</p>
            <Group>
              <MenuRow emoji="📦" color={0xFF5C6BC0} title={t('export_restore')} sub={t('export_sub')} onClick={() => navigate('/backup')} />
            </Group>
          </>
        )}
      </main>
      {confirm && (
        <Dialog title={t('clean_up_now')} onClose={() => setConfirm(false)} actions={<>
          <button class="text-btn" onClick={() => { setConfirm(false); navigate('/backup') }}>{t('export_first')}</button>
          <button class="text-btn" onClick={() => setConfirm(false)}>{t('cancel')}</button>
          <button class="text-btn" style={{ color: 'var(--error)' }} onClick={async () => { setConfirm(false); setDone(await cleanUpPhotos(keep)); setTick(tick + 1) }}>{t('delete')}</button>
        </>}>{t('clean_up_confirm', old)}</Dialog>
      )}
    </>
  )
}
