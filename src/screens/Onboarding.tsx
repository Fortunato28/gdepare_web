import { useState } from 'preact/hooks'
import { t, type Key } from '../lib/i18n'
import { argb } from '../lib/ui'

// First launch: five short tips (Android: OnboardingScreen), shown once; About → "Show the tips again".
const TIPS: [string | null, number, Key, Key][] = [
  [null, 0xFFFF8A6B, 'intro_welcome_title', 'intro_welcome_text'],
  ['📷', 0xFF4DB6AC, 'intro_scan_title', 'intro_scan_text'],
  ['✍️', 0xFF7986CB, 'intro_manual_title', 'intro_manual_text'],
  ['🏷️', 0xFF81C784, 'intro_categories_title', 'intro_categories_text'],
  ['👁️', 0xFFFFB74D, 'intro_privacy_title', 'intro_privacy_text'],
]

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0)
  const [emoji, color, title, text] = TIPS[i]
  const last = i === TIPS.length - 1
  return (
    <div class="intro" style={{ background: argb(color >>> 0, 0.18) }}>
      <div class="intro-top">{!last && <button class="text-btn" onClick={onDone}>{t('intro_skip')}</button>}</div>
      <div class="intro-body">
        <div class="intro-pic" style={{ background: argb(color >>> 0, 0.35) }}>
          {emoji ?? <img src="./icons/icon.svg" alt="" style={{ width: 110, height: 110, borderRadius: 28 }} />}
        </div>
        <h1>{t(title)}</h1>
        <p>{t(text)}</p>
      </div>
      <div class="intro-dots">{TIPS.map((_, j) => <span class={j === i ? 'on' : ''} style={j === i ? { background: argb(color >>> 0) } : undefined} />)}</div>
      <button class="btn intro-next" onClick={() => (last ? onDone() : setI(i + 1))}>{t(last ? 'intro_start' : 'intro_next')}</button>
    </div>
  )
}
