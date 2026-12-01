// Settings of this device (like Android's SharedPreferences: AppSettings).
import type { Lang } from './i18n'

export type LangPref = Lang | 'system'
export type ThemePref = 'system' | 'dark' | 'light'

const get = <T>(k: string, d: T): T => {
  try { const v = localStorage.getItem('gdepare.' + k); return v == null ? d : JSON.parse(v) } catch { return d }
}
const set = (k: string, v: unknown) => { try { localStorage.setItem('gdepare.' + k, JSON.stringify(v)) } catch { /* private mode: not kept */ } }

const listeners = new Set<() => void>()
export function onPrefs(l: () => void) { listeners.add(l); return () => listeners.delete(l) }
const fire = () => listeners.forEach((l) => l())

export const prefs = {
  get lang(): LangPref { return get('lang', 'system') },
  set lang(v: LangPref) { set('lang', v); fire() },
  get theme(): ThemePref { return get('theme', 'system') },
  set theme(v: ThemePref) { set('theme', v); fire() },
  get privacy(): boolean { return get('privacy', false) },
  set privacy(v: boolean) { set('privacy', v); fire() },
  /** Start screen: the camera instead of Expenses (Android: AppSettings.startOnCamera). */
  get startOnCamera(): boolean { return get('startOnCamera', false) },
  set startOnCamera(v: boolean) { set('startOnCamera', v); fire() },
  /** Buttons on Expenses: ＋ (manual expense) and 🖼 (photo library). Scanning is always there. */
  get showAddButton(): boolean { return get('showAddButton', true) },
  set showAddButton(v: boolean) { set('showAddButton', v); fire() },
  get showGalleryButton(): boolean { return get('showGalleryButton', true) },
  set showGalleryButton(v: boolean) { set('showGalleryButton', v); fire() },
  /** Size of the whole interface, 0.75–1.4 (Android: AppSettings.uiScale). */
  get uiScale(): number { const v = Number(get('uiScale', 1)); return v >= 0.75 && v <= 1.4 ? v : 1 },
  set uiScale(v: number) { set('uiScale', v); fire() },
  /** The first-launch tips were shown. */
  get introShown(): boolean { return get('introShown', false) },
  set introShown(v: boolean) { set('introShown', v); fire() },
  /** Receipt photos kept for this many months (0 = forever, the default). */
  get photoKeepMonths(): number { return get('photoKeepMonths', 0) },
  set photoKeepMonths(v: number) { set('photoKeepMonths', v); fire() },
  get lastCleanupMonth(): string { return get('lastCleanupMonth', '') },
  set lastCleanupMonth(v: string) { set('lastCleanupMonth', v) },
  /** Feedback sent this month (limit 50, as on Android). */
  get feedbackMonth(): string { return get('feedbackMonth', '') },
  set feedbackMonth(v: string) { set('feedbackMonth', v) },
  get feedbackCount(): number { return get('feedbackCount', 0) },
  set feedbackCount(v: number) { set('feedbackCount', v) },
}
