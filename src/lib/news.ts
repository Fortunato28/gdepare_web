// Messages from the developer (Android: DeveloperNews). The same file in the public catalog repository,
// downloaded at most twice a day; every message ever received is kept here (an archive). Nothing is sent.
//
// Format 1: {"format":1,"messages":[{"id","date","title":{"en","ru","sr"},"text":{…},"link"?,
//   "minVersion"?,"maxVersion"? (Android versionCodes), "platforms"? (["android","web"])}]}
// On the web a message with minVersion/maxVersion is shown only if "platforms" includes "web".
import { lang } from './i18n'
import { toLatin } from './serbian'
import { poke } from './db'

const SOURCES = [
  'https://raw.githubusercontent.com/Fortunato28/gdepare-catalog/main/news/v1/messages.json',
  'https://cdn.jsdelivr.net/gh/Fortunato28/gdepare-catalog@main/news/v1/messages.json',
]
const KEY = 'gdepare.news'

interface Raw { id: string; date: string; title: Record<string, string>; text: Record<string, string>; link?: string; minVersion?: number; maxVersion?: number; platforms?: string[] }
interface Stored { messages: Raw[]; read: string[]; fetched: number }
export interface NewsMessage { id: string; date: string; title: string; text: string; link: string | null; unread: boolean }

function load(): Stored {
  try { const v = localStorage.getItem(KEY); if (v) return JSON.parse(v) as Stored } catch { /* empty */ }
  return { messages: [], read: [], fetched: 0 }
}
function save(s: Stored) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* not kept */ } }

function forWeb(m: Raw): boolean {
  if (!m.id || !m.title || !m.text) return false
  if (m.platforms) return m.platforms.includes('web')
  return m.minVersion == null && m.maxVersion == null
}

/** Parses the file; null if it isn't one. */
export function parseNews(body: string): Raw[] | null {
  try {
    const j = JSON.parse(body) as { format?: number; messages?: Raw[] }
    if (j.format !== 1 || !Array.isArray(j.messages)) return null
    return j.messages.filter(forWeb)
  } catch { return null }
}

/** Archive + new file: same id -> the file's version; ids gone from the file stay. */
export function mergeNews(archive: Raw[], fresh: Raw[]): Raw[] {
  const byId = new Map(archive.map((m) => [m.id, m]))
  for (const m of fresh) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
}

function localized(m: Record<string, string>): string {
  const l = lang()
  if (l === 'sr_latn') return m['sr'] ? toLatin(m['sr']) : m['en'] ?? ''
  return m[l] ?? m['en'] ?? Object.values(m)[0] ?? ''
}

export function newsMessages(): NewsMessage[] {
  const s = load()
  const read = new Set(s.read)
  return s.messages.map((m) => ({
    id: m.id, date: m.date, title: localized(m.title), text: localized(m.text),
    link: m.link && /^https:\/\//.test(m.link) ? m.link : null, unread: !read.has(m.id),
  }))
}

export function unreadNews(): number {
  const s = load()
  const read = new Set(s.read)
  return s.messages.filter((m) => !read.has(m.id)).length
}

export function markNewsRead(): void {
  const s = load()
  s.read = [...new Set([...s.read, ...s.messages.map((m) => m.id)])]
  save(s)
  poke()
}

/** Downloads the file if the last download is older than 12 hours (or [force]). */
export async function refreshNews(force = false): Promise<boolean> {
  const s = load()
  if (!force && Date.now() - s.fetched < 12 * 3600_000) return true
  for (const url of SOURCES) {
    try {
      const r = await fetch(url, { cache: 'no-store' })
      if (!r.ok) continue
      const fresh = parseNews(await r.text())
      if (!fresh) continue
      const now = load()
      now.messages = mergeNews(now.messages, fresh)
      now.fetched = Date.now()
      save(now)
      poke()
      return true
    } catch { /* next source */ }
  }
  return false
}
