import { useEffect, useState } from 'preact/hooks'
import { TopBar, PrivacyButton, Amount, Dialog, snackbar, SnackbarHost } from '../components'
import { CategoryPicker } from '../CategoryPicker'
import { receipt, itemsOf, storeOf, deleteExpense, restoreExpense, setItemCategory, forgetItemCategory, signed, accounts, setReceiptAccount, type Item } from '../lib/repo'
import { all, one } from '../lib/db'
import { idb } from '../lib/idb'
import { t, locale, isKey } from '../lib/i18n'
import { cleanShop, formatQuantity } from '../lib/money'
import { useDb, navigate, back, argb } from '../lib/ui'
import { ZONE } from '../lib/time'
import { retryDownload, fetchReceipt, attachPhoto } from '../lib/capture'
import { readPhotos, isReading, onReading, confirmReading } from '../lib/photoReading'
import { autoCategorize } from '../lib/autocat'
import { toJpeg } from '../lib/qr'

function Photo({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let u: string | null = null
    void idb.get<Uint8Array>('photos', path).then((b) => { if (b) { u = URL.createObjectURL(new Blob([b as BlobPart], { type: 'image/jpeg' })); setUrl(u) } })
    return () => { if (u) URL.revokeObjectURL(u) }
  }, [path])
  return url ? <a href={url} target="_blank"><img src={url} style={{ width: '100%', borderRadius: 12, marginTop: 8 }} /></a> : null
}

export function ReceiptView({ id }: { id: number }) {
  useDb()
  const r = receipt(id)
  const [picking, setPicking] = useState<Item | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [pickingAccount, setPickingAccount] = useState(false)
  const [readError, setReadError] = useState<string | null>(null)
  const [readingNow, setReadingNow] = useState(isReading(id))
  useEffect(() => onReading(() => setReadingNow(isReading(id))), [id])
  if (!r) return <TopBar title={t('receipt')} />
  const items = itemsOf(id)
  const store = storeOf(id)
  const account = accounts().find((a) => a.id === r.accountId)
  const raw = one<{ qrUrl: string; errorMessage: string | null }>('SELECT qrUrl, errorMessage FROM raw_receipts WHERE receiptId = ? ORDER BY id LIMIT 1', [id])
  const download = async (again: boolean) => {
    setDownloading(true)
    try { await (again ? retryDownload(id) : fetchReceipt(id)) } finally { setDownloading(false) }
  }
  const photos = all<{ relativePath: string }>('SELECT relativePath FROM receipt_photos WHERE receiptId = ? ORDER BY position', [id])
  const at = r.issuedAt ?? r.createdAt
  const when = new Intl.DateTimeFormat(locale(), { dateStyle: 'full', timeStyle: 'short', timeZone: ZONE }).format(new Date(at))
  const title = cleanShop(store?.store) ?? r.note ?? items[0]?.categoryName ?? t('receipt')

  return (
    <>
      <TopBar title={t('receipt')}>
        <PrivacyButton />
        {r.deletedAt == null && <button class="text-btn" onClick={() => navigate(`/edit/${id}`)}>{t('edit')}</button>}
      </TopBar>
      <main class="content">
        <div class="card">
          <div style={{ fontSize: 22, fontWeight: 600 }}>{title}</div>
          <div style={{ fontSize: 30, fontWeight: 600, margin: '4px 0' }}>{r.totalAmount == null ? '—' : <Amount value={signed(r)} currency={r.currency} />}</div>
          <div class="muted">{when}</div>
          <button class="chip" style={{ border: 0, background: argb(account?.color, 0.3) }} disabled={r.deletedAt != null} onClick={() => setPickingAccount(true)}>{account ? `${account.icon ?? ''} ${account.name}` : '＋ ' + t('account_of')}</button>
          {store && r.note && r.note !== title && <p>{r.note}</p>}
        </div>
        {(r.status === 'PENDING' || r.status === 'FAILED') && r.deletedAt == null && (
          <div class="card low">
            <div class={r.status === 'FAILED' ? 'err' : ''}>{t(r.status === 'FAILED' ? 'status_failed' : 'status_pending')}</div>
            {raw?.errorMessage && <div class="muted small">{t('download_error', raw.errorMessage)}</div>}
            <button class="btn outline" style={{ marginTop: 8 }} disabled={downloading} onClick={() => void download(r.status === 'FAILED')}>
              {downloading ? t('downloading') : t(r.status === 'FAILED' ? 'retry_download' : 'download_now')}
            </button>
          </div>
        )}
        {(r.status === 'NO_QR' || r.status === 'RECOGNIZED') && r.deletedAt == null && (
          <div class="card low">
            {readingNow ? (
              <><div>{t('reading_now')}</div><div class="progress" style={{ marginTop: 8 }} /></>
            ) : (
              <>
                <div class="small">{r.status === 'RECOGNIZED' ? t('read_from_photo') : t('not_read_yet')}</div>
                {readError && <div class="err">{readError}</div>}
                <div class="inline" style={{ marginTop: 8 }}>
                  {r.status === 'RECOGNIZED' && <button class="btn" onClick={() => confirmReading(id)}>{t('looks_right')}</button>}
                  <button class="btn outline" onClick={async () => {
                    setReadError(null)
                    const o = await readPhotos(id, true)
                    if (o === 'NO_MODELS') setReadError(t('ocr_models_failed'))
                  }}>{t(r.status === 'RECOGNIZED' ? 'read_again' : 'read_text')}</button>
                </div>
              </>
            )}
          </div>
        )}
        {items.length > 0 && (
          <div class="card low">
            <div class="muted small">{t('items')}</div>
            <table class="items"><tbody>
              {items.map((i) => (
                <tr>
                  <td>
                    <div>{i.name}</div>
                    <button class="chip" style={{ border: 0 }} onClick={() => r.deletedAt == null && setPicking(i)}>
                      {i.categoryName ? `${i.categoryIcon ?? ''} ${i.parentName ? i.parentName + ' › ' : ''}${i.categoryName}` : '＋ ' + t('uncategorized')}
                      {i.categorySource === 'AUTO' ? ' ✨' : ''}
                    </button>
                    {i.quantity !== 1000 && <div class="muted small">{formatQuantity(i.quantity)} × <Amount value={i.unitPrice} currency={r.currency} /></div>}
                  </td>
                  <td class="amt" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><Amount value={i.totalAmount} currency={r.currency} /></td>
                </tr>
              ))}
            </tbody></table>
          </div>
        )}
        {store && (
          <div class="card low small">
            <div class="muted">{t('details')}</div>
            <div>{t('company')}: {store.merchant}</div>
            {store.address && <div>{t('address')}: {store.address}</div>}
            {store.pib && <div>{t('pib')}: {store.pib}</div>}
            {r.paymentMethod && <div>{t('payment')}: {r.paymentMethod.split(',').map((m) => { const k = 'pay_' + m; return isKey(k) ? t(k) : m }).join(', ')}</div>}
            {r.pfrNumber && <div>{t('pfr')}: {r.pfrNumber}</div>}
            {raw && <div><a href={raw.qrUrl} target="_blank" rel="noopener">{t('qr_link')}</a></div>}
          </div>
        )}
        {photos.length > 0 && <div class="card low"><div class="muted small">{t('photos')}</div>{photos.map((p) => <Photo path={p.relativePath} />)}</div>}
        {r.deletedAt == null && (
          <div class="inline" style={{ margin: '12px 0' }}>
            <label class="btn outline" style={{ textAlign: 'center' }}>📷 {t('add_photo')}
              <input type="file" accept="image/*" multiple hidden onChange={async (e) => {
                const files = (e.target as HTMLInputElement).files
                if (!files) return
                for (const f of Array.from(files)) {
                  try { const img = await createImageBitmap(f); const jpeg = await toJpeg(img); img.close(); await attachPhoto(id, jpeg, Date.now(), null, 'GALLERY') } catch { /* not a picture */ }
                }
              }} />
            </label>
            {r.recurringId == null && r.totalAmount != null && <button class="btn outline" onClick={() => navigate(`/recurring/new?from=${id}`)}>{t('make_recurring')}</button>}
          </div>
        )}
        <p class="center">
          {r.deletedAt == null
            ? <button class="btn danger" onClick={() => setConfirmDelete(true)}>{t('delete')}</button>
            : <button class="btn outline" onClick={() => { restoreExpense(id); snackbar(t('restore_done')) }}>{t('restore')}</button>}
        </p>
      </main>
      {picking && (
        <Dialog title={picking.name} onClose={() => setPicking(null)} actions={<button class="text-btn" onClick={() => setPicking(null)}>{t('cancel')}</button>}>
          <div style={{ maxHeight: '60vh', overflow: 'auto' }}>
            <CategoryPicker value={picking.categoryId} selectOnOpen={false} create
              auto={picking.normalizedName ? { hint: t('auto_again_hint') } : undefined} onChange={(v) => {
                if (typeof v === 'number') setItemCategory(picking.id, v)
                else { forgetItemCategory(picking.id); void autoCategorize(true, true) }
                setPicking(null)
              }} />
          </div>
        </Dialog>
      )}
      {pickingAccount && (
        <Dialog title={t('account_of')} onClose={() => setPickingAccount(false)} actions={<button class="text-btn" onClick={() => setPickingAccount(false)}>{t('cancel')}</button>}>
          {accounts().map((a) => (
            <button class="list-item" onClick={() => { setReceiptAccount(id, a.id); setPickingAccount(false) }}>
              <span class="round-icon" style={{ background: argb(a.color, 0.3) }}>{a.icon}</span>
              <span class="main">{a.name}</span>{a.id === r.accountId && <span>✓</span>}
            </button>
          ))}
        </Dialog>
      )}
      {confirmDelete && (
        <Dialog onClose={() => setConfirmDelete(false)} actions={<>
          <button class="text-btn" onClick={() => setConfirmDelete(false)}>{t('cancel')}</button>
          <button class="text-btn" style={{ color: 'var(--error)' }} onClick={() => { deleteExpense(id); back() }}>{t('delete')}</button>
        </>}>{t('delete_confirm')}</Dialog>
      )}
      <SnackbarHost />
    </>
  )
}
