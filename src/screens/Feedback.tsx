import { useEffect, useRef, useState } from 'preact/hooks'
import { TopBar } from '../components'
import { t, lang } from '../lib/i18n'
import { prefs } from '../lib/prefs'
import { APP_VERSION } from '../lib/backup'
import { toJpeg } from '../lib/qr'

// Feedback by email, as on Android: written or dictated, with up to 5 pictures, sent from the user's own
// address by their email app. Nothing is sent by GdePare itself.
export const FEEDBACK_ADDRESS = 'gdepare.feedback@gmail.com'
export const FEEDBACK_LIMIT = 50
const MAX_PICTURES = 5
const DRAFT = 'gdepare.feedbackDraft'

const SPEECH_LANGS = [['en', 'en-US', 'English'], ['ru', 'ru-RU', 'Русский'], ['sr', 'sr-RS', 'Српски']] as const

interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void; stop(): void
}
const SpeechRecognition = (globalThis as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition
  ?? (globalThis as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition

const month = () => new Date().toISOString().slice(0, 7)
export function feedbackLeft(): number {
  return prefs.feedbackMonth === month() ? Math.max(0, FEEDBACK_LIMIT - prefs.feedbackCount) : FEEDBACK_LIMIT
}
function countOne() {
  if (prefs.feedbackMonth !== month()) { prefs.feedbackMonth = month(); prefs.feedbackCount = 0 }
  prefs.feedbackCount = prefs.feedbackCount + 1
}

/** What is added to the letter: nothing about expenses. */
export function diagnostics(): string {
  const ua = navigator.userAgent
  const device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac'
    : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'other'
  const os = /OS (\d+[_.]\d+)/.exec(ua)?.[1]?.replace('_', '.') ?? /Android (\d+)/.exec(ua)?.[1] ?? ''
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'other'
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  return [`GdePare web ${APP_VERSION}`, `${device}${os ? ' ' + os : ''}`, `${browser}${installed ? ', installed' : ''}`, `language ${lang()}`].join(' · ')
}

export function Feedback() {
  const [text, setText] = useState(() => { try { return localStorage.getItem(DRAFT) ?? '' } catch { return '' } })
  const [pictures, setPictures] = useState<{ file: File; url: string }[]>([])
  const [speechLang, setSpeechLang] = useState(() => (lang() === 'sr_latn' ? 'sr' : lang()))
  const [listening, setListening] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const [left, setLeft] = useState(feedbackLeft)
  const rec = useRef<Recognition | null>(null)
  const wantListening = useRef(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const pick = useRef<HTMLInputElement>(null)
  const shown = useRef(pictures)
  shown.current = pictures

  useEffect(() => { try { localStorage.setItem(DRAFT, text) } catch { /* not kept */ } }, [text])
  useEffect(() => () => { wantListening.current = false; rec.current?.stop(); shown.current.forEach((p) => URL.revokeObjectURL(p.url)) }, [])

  const stop = () => { wantListening.current = false; rec.current?.stop(); setListening(false) }
  const speak = () => {
    if (!SpeechRecognition) { setMessage({ text: t('feedback_no_speech'), error: true }); return }
    if (listening) { stop(); return }
    const r = new SpeechRecognition()
    r.lang = SPEECH_LANGS.find(([k]) => k === speechLang)?.[1] ?? 'en-US'
    r.continuous = true
    r.interimResults = false
    r.onresult = (e) => {
      let said = ''
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) said += e.results[i][0].transcript
      said = said.trim()
      if (said) setText((old) => (old && !/\s$/.test(old) ? old + ' ' : old) + said)
    }
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return // silence: it starts again by itself
      wantListening.current = false
      const m = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? t('feedback_mic_denied')
        : e.error === 'network' ? t('feedback_speech_network')
          : e.error === 'language-not-supported' ? t('feedback_speech_lang') : t('feedback_speech_error', e.error)
      setMessage({ text: m, error: true })
    }
    // Listens until Stop: after each pause the browser ends the session, so it is started again.
    r.onend = () => { if (wantListening.current) { try { r.start() } catch { setListening(false) } } else setListening(false) }
    rec.current = r
    wantListening.current = true
    setMessage(null)
    try { r.start(); setListening(true) } catch (e) { setMessage({ text: t('feedback_speech_error', String(e)), error: true }) }
  }

  const addPictures = async (files: FileList) => {
    const added: { file: File; url: string }[] = []
    for (const f of Array.from(files).slice(0, MAX_PICTURES - pictures.length)) {
      try {
        // A copy without the original's metadata (location, device), at most 1600 px.
        const img = await createImageBitmap(f)
        const jpeg = await toJpeg(img, 1600, 0.85)
        img.close()
        const file = new File([jpeg as BlobPart], `gdepare-${pictures.length + added.length + 1}.jpg`, { type: 'image/jpeg' })
        added.push({ file, url: URL.createObjectURL(file) })
      } catch { /* not a picture */ }
    }
    setPictures((p) => [...p, ...added])
  }

  const send = async () => {
    stop()
    const body = text.trim()
    if (!body) { setMessage({ text: t('feedback_empty'), error: true }); area.current?.focus(); return }
    if (feedbackLeft() === 0) { setMessage({ text: t('feedback_limit_reached', FEEDBACK_LIMIT), error: true }); return }
    const letter = `${body}\n\n—\n${diagnostics()}`
    const files = pictures.map((p) => p.file)
    if (files.length > 0 && navigator.canShare?.({ files })) {
      // Pictures can't go in a mailto: link: the share menu takes them to the email app.
      try {
        await navigator.share({ files, title: t('feedback_subject'), text: `${FEEDBACK_ADDRESS}\n\n${letter}` })
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
        throw e
      }
    } else {
      location.href = `mailto:${FEEDBACK_ADDRESS}?subject=${encodeURIComponent(t('feedback_subject'))}&body=${encodeURIComponent(letter)}`
    }
    countOne()
    setLeft(feedbackLeft())
    setText('')
    pictures.forEach((p) => URL.revokeObjectURL(p.url))
    setPictures([])
    setMessage({ text: t('feedback_sent') })
  }

  const copy = async () => {
    try { await navigator.clipboard.writeText(FEEDBACK_ADDRESS); setMessage({ text: t('copied') }) } catch { /* not allowed */ }
  }

  return (
    <>
      <TopBar title={t('feedback')}>
        <button class="text-btn" onClick={() => void send()}>{t('feedback_send')}</button>
      </TopBar>
      <main class="content">
        <p class="muted small">{t('feedback_hint')}</p>
        {SpeechRecognition && (
          <div class="card low">
            <div class="segmented" style={{ marginBottom: 10 }}>
              {SPEECH_LANGS.map(([k, , label]) => (
                <button class={speechLang === k ? 'on' : ''} disabled={listening} onClick={() => setSpeechLang(k)}>{label}</button>
              ))}
            </div>
            <button class={'btn' + (listening ? ' danger-fill' : '')} onClick={speak}>🎤 {listening ? t('feedback_stop') : t('feedback_speak')}</button>
            {listening && <div class="muted small" style={{ marginTop: 8 }}>{t('feedback_listening')}</div>}
          </div>
        )}
        <label class="field">
          <span>{t('feedback_text')}</span>
          <textarea ref={area} class="input" rows={8} value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
        </label>
        {message && <p class={message.error ? 'err' : 'muted'}>{message.text}</p>}
        <div class="pictures">
          {pictures.map((p, i) => (
            <div class="picture">
              <img src={p.url} alt="" />
              <button class="cam-btn" aria-label={t('remove')} onClick={() => { URL.revokeObjectURL(p.url); setPictures(pictures.filter((_, j) => j !== i)) }}>✕</button>
            </div>
          ))}
        </div>
        {pictures.length < MAX_PICTURES && (
          <button class="btn outline" onClick={() => pick.current?.click()}>🖼 {t('feedback_add_pictures', pictures.length, MAX_PICTURES)}</button>
        )}
        <input ref={pick} type="file" accept="image/*" multiple hidden onChange={(e) => {
          const f = (e.target as HTMLInputElement).files
          if (f?.length) void addPictures(f)
          ;(e.target as HTMLInputElement).value = ''
        }} />
        <p class="muted small">{t('feedback_pictures_privacy')}</p>
        {pictures.length > 0 && (
          <p class="muted small">{t('feedback_share_hint', FEEDBACK_ADDRESS)} <button class="text-btn" onClick={() => void copy()}>{t('copy_address')}</button></p>
        )}
        <p class="center"><button class="btn" onClick={() => void send()}>{t('feedback_send')}</button></p>
        <p class="muted small">{t('feedback_privacy', FEEDBACK_ADDRESS)}</p>
        <p class="muted small">{t('feedback_left', left, FEEDBACK_LIMIT)}</p>
      </main>
    </>
  )
}
