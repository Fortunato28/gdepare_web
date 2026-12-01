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

function useRoute(): string {
  const [h, setH] = useState(location.hash.slice(1) || '/')
  useEffect(() => {
    const f = () => { setH(location.hash.slice(1) || '/'); window.scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return h
}

export function App() {
  const route = useRoute()
  const [, setV] = useState(0)
  useEffect(() => onPrefs(() => setV((x) => x + 1)), [])
  const [path, query] = route.split('?')
  const p = path.split('/').filter(Boolean)
  const params = new URLSearchParams(query ?? '')
  switch (p[0]) {
    case 'add': return <Entry key="add" />
    case 'edit': return <Entry key={'e' + p[1]} editId={Number(p[1])} />
    case 'receipt': return <ReceiptView key={p[1]} id={Number(p[1])} />
    case 'history': return <Home key={'h' + p[1]} month={p[1]} />
    case 'settings': return <Settings />
    case 'categories': return <Categories open={params.get('open')} />
    case 'backup': return <Backup />
    case 'trash': return <Trash />
    case 'about': return <About />
    case 'scan': return <Camera />
    case 'rules': return <Rules />
    case 'storage': return <Storage />
    case 'feedback': return <Feedback />
    default: return <Home key="home" />
  }
}
