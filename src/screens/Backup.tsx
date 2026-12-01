import { useEffect, useState } from 'preact/hooks'
import { TopBar, Dialog } from '../components'
import { t, locale } from '../lib/i18n'
import { makeExport, lastExportAt, checkExport, applyRestore, savedCopies, bringBack, deleteCopy, type Check, type SavedCopy } from '../lib/backup'
import { ZONE } from '../lib/time'

const fmtDate = (ms: number) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short', timeZone: ZONE }).format(new Date(ms))
const fmtSize = (b: number) => b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB'

export function Backup() {
  const [file, setFile] = useState<File | null>(null)
  const [working, setWorking] = useState(false)
  const [last, setLast] = useState<number | null>(null)
  const [persisted, setPersisted] = useState(false)
  const [check, setCheck] = useState<Check | 'checking' | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [copies, setCopies] = useState<SavedCopy[]>([])
  const [confirmBack, setConfirmBack] = useState<SavedCopy | null>(null)
  /** Shown until the screen is left: a restore or bring-back has finished. */
  const [done, setDone] = useState(false)
  const refresh = () => { void lastExportAt().then(setLast); void savedCopies().then(setCopies) }
  useEffect(() => { refresh(); void navigator.storage?.persisted?.().then(setPersisted) }, [])

  const make = async () => {
    setWorking(true)
    try {
      const { name, bytes } = await makeExport()
      setFile(new File([bytes as BlobPart], name, { type: 'application/zip' }))
      refresh()
    } finally { setWorking(false) }
  }
  const share = async () => {
    if (!file) return
    try { await navigator.share({ files: [file], title: file.name }) } catch { /* cancelled */ }
  }
  const download = () => {
    if (!file) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  }
  const canShare = file != null && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })

  const pick = async (f: File | undefined) => {
    if (!f) return
    setCheck('checking')
    setCheck(await checkExport(new Uint8Array(await f.arrayBuffer())))
  }
  const restore = async () => {
    if (!check || check === 'checking' || !check.ok) return
    setConfirm(false)
    setWorking(true)
    setDone(false)
    try { await applyRestore(check.staged); setCheck(null); setDone(true); refresh() } finally { setWorking(false) }
  }

  return (
    <>
      <TopBar title={t('export_restore')} />
      <main class="content">
        <div class="card">
          <h3 style={{ margin: '0 0 6px' }}>{t('export_title')}</h3>
          <p class="small">{t('export_text')}</p>
          <p class="small muted">{t('last_export', last ? fmtDate(last) : t('never'))}</p>
          {working && !file && <div class="progress" />}
          {!file ? <button class="btn" disabled={working} onClick={make}>{working ? t('export_working') : t('export_make')}</button> : (
            <div class="inline" style={{ flexWrap: 'wrap' }}>
              {canShare && <button class="btn" onClick={share}>{t('export_share')}</button>}
              <button class={canShare ? 'btn outline' : 'btn'} onClick={download}>{t('export_download')}</button>
            </div>
          )}
          {file && <p class="small muted">{file.name} · {fmtSize(file.size)}</p>}
        </div>
        <p class="small muted">⚠️ {t('storage_warning')}{persisted ? ' ' + t('storage_persisted') : ''}</p>
        <div class="card">
          <h3 style={{ margin: '0 0 6px' }}>{t('restore_title')}</h3>
          <p class="small">{t('restore_text')}</p>
          {check == null && (
            <label class="btn outline" style={{ display: 'inline-block' }}>
              {t('restore_choose')}
              <input type="file" accept=".zip,application/zip" hidden onChange={(e) => void pick(e.currentTarget.files?.[0])} />
            </label>
          )}
          {check === 'checking' && <><p>{t('restore_checking')}</p><div class="progress" /></>}
          {check && check !== 'checking' && (check.ok ? (
            <div class="card low">
              <div>✅ {t('restore_ok')}</div>
              {check.createdAt && <div class="small">{t('restore_made', fmtDate(check.createdAt))}</div>}
              <div class="small">{t('restore_counts', check.expenses, check.photos)}</div>
              <div class="inline" style={{ marginTop: 10 }}>
                <button class="btn" disabled={working} onClick={() => setConfirm(true)}>{t('restore_go')}</button>
                <button class="text-btn" onClick={() => setCheck(null)}>{t('cancel')}</button>
              </div>
            </div>
          ) : (
            <div>
              <p class="err">{t(({ not_backup: 'restore_not_backup', newer: 'restore_newer', older: 'restore_older', damaged: 'restore_damaged' } as const)[check.reason])}</p>
              <button class="btn outline" onClick={() => setCheck(null)}>OK</button>
            </div>
          ))}
        </div>
        {done && <div class="card" role="status">✅ {t('restore_done')}</div>}
        {copies.map((c) => (
          <div class="card low">
            <div>🗃️ {t('saved_copies')}</div>
            <div class="small muted">{fmtDate(c.createdAt)} · {fmtSize(c.bytes)}</div>
            <div class="inline" style={{ marginTop: 8 }}>
              <button class="btn outline" disabled={working} onClick={() => setConfirmBack(c)}>{t('bring_back')}</button>
              <button class="btn danger" onClick={async () => { await deleteCopy(c.key); refresh() }}>{t('delete')}</button>
            </div>
          </div>
        ))}
      </main>
      {confirm && (
        <Dialog title={t('restore_title')} onClose={() => setConfirm(false)} actions={<>
          <button class="text-btn" onClick={() => setConfirm(false)}>{t('cancel')}</button>
          <button class="text-btn" onClick={restore}>{t('restore_go')}</button>
        </>}>{t('restore_confirm')}</Dialog>
      )}
      {confirmBack && (
        <Dialog title={t('bring_back')} onClose={() => setConfirmBack(null)} actions={<>
          <button class="text-btn" onClick={() => setConfirmBack(null)}>{t('cancel')}</button>
          <button class="text-btn" onClick={async () => {
            const c = confirmBack
            setConfirmBack(null); setDone(false); setWorking(true)
            try { await bringBack(c.key); setDone(true); refresh() } finally { setWorking(false) }
          }}>{t('bring_back')}</button>
        </>}>{t('bring_back_confirm')}</Dialog>
      )}
    </>
  )
}
