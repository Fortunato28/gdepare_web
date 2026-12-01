import { useEffect, useState } from 'preact/hooks'
import { onPrefs } from './lib/prefs'
import { Home } from './screens/Home'
import { Entry } from './screens/Entry'
import { ReceiptView } from './screens/ReceiptView'
import { Settings } from './screens/Settings'
import { Categories } from './screens/Categories'
import { Backup } from './screens/Backup'
import { Trash } from './screens/Trash'
import { About } from './screens/About'
import { Camera } from './screens/Camera'
import { Rules } from './screens/Rules'
import { Storage } from './screens/Storage'
import { Feedback } from './screens/Feedback'
import { Accounts, AccountView } from './screens/Accounts'
import { Currencies } from './screens/Currencies'
import { Stats } from './screens/Stats'
import { Inbox, Uncategorized, inboxCount } from './screens/Inbox'
import { News } from './screens/News'
import { RecurringList, RecurringEditor } from './screens/Recurring'
import { AiSettings } from './screens/AiSettings'
import { Onboarding } from './screens/Onboarding'
import { CategoryExpenses } from './screens/CategoryExpenses'
import { prefs } from './lib/prefs'
import { BottomBar, type Tab } from './components'
import { useDb } from './lib/ui'

function useRoute(): string {
  const [h, setH] = useState(location.hash.slice(1) || '/')
  useEffect(() => {
    const f = () => { setH(location.hash.slice(1) || '/'); window.scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return h
}

/** Main screens get the bottom bar. */
function WithBar({ tab, children }: { tab: Tab; children: preact.ComponentChildren }) {
  useDb()
  return <>{children}<BottomBar active={tab} badge={inboxCount()} /></>
}

export function App() {
  const route = useRoute()
  const [, setV] = useState(0)
  useEffect(() => onPrefs(() => setV((x) => x + 1)), [])
  if (!prefs.introShown) return <Onboarding onDone={() => { prefs.introShown = true }} />
  const [path, query] = route.split('?')
  const p = path.split('/').filter(Boolean)
  const params = new URLSearchParams(query ?? '')
  switch (p[0]) {
    case 'add': return <Entry key="add" />
    case 'edit': return <Entry key={'e' + p[1]} editId={Number(p[1])} />
    case 'receipt': return <ReceiptView key={p[1]} id={Number(p[1])} />
    case 'history': return <Home key={'h' + p[1]} month={p[1]} />
    case 'accounts': return <WithBar tab="accounts"><Accounts /></WithBar>
    case 'account': return <AccountView key={p[1]} id={Number(p[1])} />
    case 'currencies': return <Currencies />
    case 'uncategorized': return <Uncategorized />
    case 'news': return <News />
    case 'ai': return <AiSettings />
    case 'category': return <CategoryExpenses key={route} id={p[1] === 'none' ? null : Number(p[1])} from={params.get('from') ?? ''} to={params.get('to') ?? ''} />
    case 'recurring': return p[1] ? <RecurringEditor key={route} id={p[1] === 'new' ? null : Number(p[1])} fromReceipt={params.get('from') ? Number(params.get('from')) : undefined} /> : <RecurringList />
    case 'stats': return <WithBar tab="stats"><Stats /></WithBar>
    case 'inbox': return <WithBar tab="inbox"><Inbox /></WithBar>
    case 'settings': return <Settings />
    case 'categories': return <Categories open={params.get('open')} />
    case 'backup': return <Backup />
    case 'trash': return <Trash />
    case 'about': return <About />
    case 'scan': return <Camera />
    case 'rules': return <Rules />
    case 'storage': return <Storage />
    case 'feedback': return <Feedback />
    default: return <WithBar tab="expenses"><Home key="home" /></WithBar>
  }
}
