import { useEffect, useState } from 'preact/hooks'
import { TopBar } from '../components'
import { newsMessages, markNewsRead, refreshNews } from '../lib/news'
import { t, locale } from '../lib/i18n'
import { useDb } from '../lib/ui'

/** News from the developer; opening the screen marks them read (Android: NewsScreen). */
export function News() {
  useDb()
  const [shown] = useState(() => newsMessages()) // "New" labels as they were when opened
  const list = newsMessages().map((m) => ({ ...m, unread: shown.find((s) => s.id === m.id)?.unread ?? true }))
  // Read when opened, after the fresh download, and when leaving (whichever comes first).
  useEffect(() => { markNewsRead(); void refreshNews(true).then(markNewsRead); return markNewsRead }, [])
  const fmt = (d: string) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'))
  return (
    <>
      <TopBar title={t('news')} />
      <main class="content">
        {list.length === 0 && <p class="muted center">{t('news_empty')}</p>}
        {list.map((m) => (
          <div class="card">
            <div class="muted small">{fmt(m.date)}{m.unread && <span class="chip" style={{ marginLeft: 8 }}>{t('new_label')}</span>}</div>
            <div style={{ fontSize: 18, fontWeight: 600, margin: '4px 0' }}>{m.title}</div>
            <div style={{ whiteSpace: 'pre-line' }}>{m.text}</div>
            {m.link && <p><a href={m.link} target="_blank" rel="noopener">{new URL(m.link).hostname} ↗</a></p>}
          </div>
        ))}
      </main>
    </>
  )
}
