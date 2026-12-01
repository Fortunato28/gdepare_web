import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { prefs } from './lib/prefs'
import { t } from './lib/i18n'
import { back } from './lib/ui'
import { formatMoney } from './lib/money'

const EYE = 'M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z'
const EYE_OFF = 'M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z'
const GEAR = 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.488.488 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z'
const ARROW = 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z'

export function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
}
const CAMERA = 'M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z'
const MORE = 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z'
export const ICONS = { EYE, EYE_OFF, GEAR, ARROW, CAMERA, MORE }

export function TopBar({ title, backButton = true, children }: { title: ComponentChildren; backButton?: boolean; children?: ComponentChildren }) {
  return (
    <header class="topbar">
      {backButton && <button class="icon-btn" aria-label={t('back')} onClick={back}><Icon d={ARROW} /></button>}
      <h1>{title}</h1>
      {children}
    </header>
  )
}

/** One switch for the whole app: every amount is blurred (Android: PrivacyButton + privateAmount()). */
export function PrivacyButton() {
  const on = prefs.privacy
  return (
    <button class="icon-btn" aria-label={on ? t('show_amounts') : t('hide_amounts')} onClick={() => { prefs.privacy = !on }}>
      <Icon d={on ? EYE_OFF : EYE} />
    </button>
  )
}

export function Amount({ value, currency, class: cls }: { value: number; currency: string; class?: string }) {
  return <span class={(cls ?? '') + (prefs.privacy ? ' private' : '')}>{formatMoney(value, currency)}</span>
}

/** Card details and similar private text: hidden in privacy mode. */
export function Private({ children }: { children: ComponentChildren }) {
  return <span class={prefs.privacy ? 'private' : ''}>{children}</span>
}

export function Dialog({ title, children, actions, onClose }: { title?: string; children: ComponentChildren; actions: ComponentChildren; onClose: () => void }) {
  return (
    <div class="dialog-back" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div class="dialog" role="dialog">
        {title && <h2>{title}</h2>}
        <div>{children}</div>
        <div class="actions">{actions}</div>
      </div>
    </div>
  )
}

type Snack = { m: string; action?: { label: string; run: () => void } }
let showSnack: ((m: string, action?: Snack['action']) => void) | null = null
/** Shown by the next screen if none is open now (e.g. "Receipt saved" after the camera closes). */
let queued: Snack | null = null
export function snackbar(message: string, action?: Snack['action']) {
  if (showSnack) showSnack(message, action)
  else queued = { m: message, action }
}

export function SnackbarHost() {
  const [s, setS] = useState<{ m: string; action?: { label: string; run: () => void }; id: number } | null>(null)
  useEffect(() => {
    showSnack = (m, action) => setS({ m, action, id: Date.now() })
    if (queued) { showSnack(queued.m, queued.action); queued = null }
    return () => { showSnack = null }
  }, [])
  useEffect(() => {
    if (!s) return
    const timer = setTimeout(() => setS(null), 4000)
    return () => clearTimeout(timer)
  }, [s?.id])
  if (!s) return null
  return (
    <div class="snackbar" role="status">
      <span>{s.m}</span>
      {s.action && <button class="text-btn" onClick={() => { s.action!.run(); setS(null) }}>{s.action.label}</button>}
    </div>
  )
}

const RECEIPTS = 'M19.5 3.5L18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2v14H3v3c0 1.66 1.34 3 3 3h12c1.66 0 3-1.34 3-3V2l-1.5 1.5zM19 19c0 .55-.45 1-1 1s-1-.45-1-1v-3H8V5h11v14zM9 7h6v2H9zm7 0h2v2h-2zm-7 3h6v2H9zm7 0h2v2h-2z'
const WALLET = 'M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z'
const CHART = 'M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z'
const INBOX = 'M19 3H4.99c-1.11 0-1.98.89-1.98 2L3 19c0 1.1.88 2 1.99 2H19c1.1 0 2-.9 2-2V5c0-1.11-.9-2-2-2zm0 12h-4c0 1.66-1.35 3-3 3s-3-1.34-3-3H4.99V5H19v10z'

export type Tab = 'expenses' | 'accounts' | 'stats' | 'inbox'

/** The Android bottom bar: Expenses · Accounts · big round Scan · Stats · Inbox (with a badge). */
export function BottomBar({ active, badge }: { active: Tab; badge: number }) {
  const tab = (id: Tab, path: string, icon: string, label: string, count = 0) => (
    <button class={'tab' + (active === id ? ' on' : '')} aria-current={active === id ? 'page' : undefined} onClick={() => { location.hash = '#' + path }}>
      <span class="tab-icon"><Icon d={icon} />{count > 0 && <span class="badge">{count > 99 ? '99+' : count}</span>}</span>
      <span class="tab-label">{label}</span>
    </button>
  )
  return (
    <nav class="bottom-bar">
      {tab('expenses', '/', RECEIPTS, t('expenses'))}
      {tab('accounts', '/accounts', WALLET, t('accounts'))}
      <button class="scan-tab" aria-label={t('scan')} onClick={() => { location.hash = '#/scan' }}><Icon d={ICONS.CAMERA} /></button>
      {tab('stats', '/stats', CHART, t('stats'))}
      {tab('inbox', '/inbox', INBOX, t('inbox'), badge)}
    </nav>
  )
}
