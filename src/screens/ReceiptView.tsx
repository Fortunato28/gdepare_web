import { useEffect, useState } from 'preact/hooks'
import { TopBar, PrivacyButton, Amount, Dialog, snackbar, SnackbarHost } from '../components'
import { CategoryPicker } from '../CategoryPicker'
import { receipt, itemsOf, storeOf, deleteExpense, restoreExpense, setItemCategory, signed, accounts, type Item } from '../lib/repo'
import { all } from '../lib/db'
import { idb } from '../lib/idb'
import { t, locale } from '../lib/i18n'
import { cleanShop, formatQuantity } from '../lib/money'
import { useDb, navigate, back, argb } from '../lib/ui'
import { ZONE } from '../lib/time'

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
  if (!r) return <TopBar title={t('receipt')} />
  const items = itemsOf(id)
  const store = storeOf(id)
  const account = accounts().find((a) => a.id === r.accountId)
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
          {account && <span class="chip" style={{ background: argb(account.color, 0.3) }}>{account.icon} {account.name}</span>}
          {store && r.note && r.note !== title && <p>{r.note}</p>}
        </div>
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
            {r.pfrNumber && <div>{t('pfr')}: {r.pfrNumber}</div>}
          </div>
        )}
        {photos.length > 0 && <div class="card low"><div class="muted small">{t('photos')}</div>{photos.map((p) => <Photo path={p.relativePath} />)}</div>}
        <p class="center">
          {r.deletedAt == null
            ? <button class="btn danger" onClick={() => setConfirmDelete(true)}>{t('delete')}</button>
            : <button class="btn outline" onClick={() => { restoreExpense(id); snackbar(t('restore_done')) }}>{t('restore')}</button>}
        </p>
      </main>
      {picking && (
        <Dialog title={picking.name} onClose={() => setPicking(null)} actions={<button class="text-btn" onClick={() => setPicking(null)}>{t('cancel')}</button>}>
          <div style={{ maxHeight: '60vh', overflow: 'auto' }}>
            <CategoryPicker value={picking.categoryId} selectOnOpen={false} onChange={(v) => {
              if (typeof v === 'number') { setItemCategory(picking.id, v); setPicking(null) }
            }} />
          </div>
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
