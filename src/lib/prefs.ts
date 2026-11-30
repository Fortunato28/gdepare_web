// Settings of this device (like Android's SharedPreferences): language, theme, privacy mode.
import type { Lang } from './i18n'

export type LangPref = Lang | 'system'
export type ThemePref = 'system' | 'dark' | 'light'

const get = <T>(k: string, d: T): T => {
  try { const v = localStorage.getItem('gdepare.' + k); return v == null ? d : JSON.parse(v) } catch { return d }
}
const set = (k: string, v: unknown) => localStorage.setItem('gdepare.' + k, JSON.stringify(v))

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
}
