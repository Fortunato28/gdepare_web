import { render } from 'preact'
import './styles.css'
import { openDatabase, all, write, run, onReplaced, flush } from './lib/db'
import { fetchPending } from './lib/capture'
import { warmUp } from './lib/qr'
import { updateRates } from './lib/rates'
import { refreshNews } from './lib/news'
import { autoCategorize } from './lib/autocat'
import { createDue } from './lib/recurring'
import { monthlyCleanup } from './lib/photoCleanup'
import { sendQueued } from './lib/catalogShare'
import { prefs, onPrefs } from './lib/prefs'
import { setLang, systemLang, starterRenames, lang, type Lang } from './lib/i18n'
import { App } from './app'

function applyLang() {
  const l: Lang = prefs.lang === 'system' ? systemLang() : prefs.lang
  setLang(l)
  // Starter categories follow the language, unless I renamed them (Android: StarterNames.apply).
  const renames = starterRenames(all<{ id: number; stableKey: string | null; name: string }>(
    'SELECT id, stableKey, name FROM categories WHERE stableKey IS NOT NULL'), lang())
  if (renames.length) write(() => renames.forEach(([id, name]) => run('UPDATE categories SET name = ? WHERE id = ?', [name, id])))
}

function applyTheme() {
  const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0F1513' : '#F5FBF7')
  // Display size: the whole interface bigger or smaller (Android: LocalDensity × scale).
  document.documentElement.style.setProperty('zoom', prefs.uiScale === 1 ? '' : String(prefs.uiScale))
}

async function start() {
  const root = document.getElementById('app')!
  applyTheme()
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)
  try {
    await openDatabase()
  } catch (e) {
    root.textContent = 'GdePare could not open its storage: ' + String(e)
    return
  }
  applyLang()
  onPrefs(() => { applyTheme(); applyLang() })
  onReplaced(applyLang)
  // Lets the browser tests wait until every change is in storage before they reload the page.
  ;(window as unknown as { gdepareSaved: () => Promise<void> }).gdepareSaved = flush
  // Ask the browser not to clear our data when space runs low (Safari may still, if the app is removed).
  void navigator.storage?.persist?.()
  // Start screen "Camera": a fresh start opens the camera over Expenses (closing it shows the expenses).
  if (prefs.startOnCamera && (location.hash === '' || location.hash === '#/')) {
    history.replaceState(null, '', '#/')
    history.pushState(null, '', '#/scan')
  }
  // Recurring expenses due today or on missed days (on the web: when the app is opened, and every hour).
  createDue()
  monthlyCleanup()
  setInterval(() => createDue(), 3600_000)
  render(<App />, root)
  // Receipts waiting for download: now, and whenever the network comes back.
  void fetchPending()
  addEventListener('online', () => void fetchPending())
  warmUp()
  // Exchange rates (today's once a day, past purchases' days) and developer news, when online.
  const daily = () => { if (navigator.onLine) { void updateRates(); void refreshNews(); void sendQueued() }; void autoCategorize() }
  setTimeout(daily, 1500)
  addEventListener('online', daily)
  if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('./sw.js')
}

void start()
