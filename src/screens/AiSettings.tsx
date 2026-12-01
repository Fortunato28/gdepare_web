import { useState } from 'preact/hooks'
import { TopBar } from '../components'
import { t, locale } from '../lib/i18n'
import { aiSettings, PROVIDERS, listModels, testAi, type Provider } from '../lib/ai'
import { autoCategorize } from '../lib/autocat'
import { all } from '../lib/db'
import { SwitchRow } from './Settings'
import { catalogShare } from '../lib/catalogShare'

/** AI with your own key (Android: AutoCategoriesScreen, AI part). Off by default. */
export function AiSettings() {
  const [, setV] = useState(0)
  const refresh = () => setV((x) => x + 1)
  const [key, setKey] = useState(aiSettings.key)
  const [model, setModel] = useState(aiSettings.model)
  const [base, setBase] = useState(aiSettings.customBase)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const [models, setModels] = useState<string[] | null>(null)
  const p = aiSettings.provider
  const save = () => { aiSettings.key = key; aiSettings.model = model; aiSettings.customBase = base; refresh() }
  const run = async (what: string, f: () => Promise<string>) => {
    save(); setBusy(what); setMessage(null)
    try { setMessage({ text: await f() }) } catch (e) { setMessage({ text: e instanceof Error ? e.message : String(e), error: true }) } finally { setBusy(null); refresh() }
  }
  const cats = () => all<{ k: string; label: string }>(`SELECT c.stableKey AS k, CASE WHEN p.id IS NULL THEN c.name ELSE p.name || ' › ' || c.name END AS label
    FROM categories c LEFT JOIN categories p ON p.id = c.parentId WHERE c.stableKey IS NOT NULL AND c.archived = 0 ORDER BY c.stableKey`).map((c): [string, string] => [c.k, c.label])
  const paused = aiSettings.pausedUntil > Date.now()
  return (
    <>
      <TopBar title={t('ai_title')} />
      <main class="content">
        <div class="group">
          <SwitchRow emoji="🤝" color={0xFF66BB6A} title={t('share_corrections')} sub={t('share_corrections_text')} checked={catalogShare.enabled}
            onChange={(v) => { catalogShare.enabled = v; refresh() }} />
        </div>
        {catalogShare.lastStatus && <p class="muted small">{catalogShare.lastStatus}</p>}
        <p class="muted small">{t('ai_hint')}</p>
        <label class="field"><span>{t('ai_provider')}</span>
          <select class="input" value={p ?? ''} onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value as Provider | ''
            aiSettings.provider = v || null
            aiSettings.model = v ? PROVIDERS[v].model : ''
            setModel(aiSettings.model); setModels(null); refresh()
          }}>
            <option value="">{t('ai_off')}</option>
            {(Object.keys(PROVIDERS) as Provider[]).map((k) => <option value={k}>{PROVIDERS[k].title}</option>)}
          </select>
        </label>
        {p && (
          <>
            {p === 'CUSTOM' && (
              <label class="field"><span>{t('ai_base_url')}</span>
                <input class="input" placeholder="https://…/v1" value={base} onInput={(e) => setBase((e.target as HTMLInputElement).value)} onChange={save} />
              </label>
            )}
            <label class="field"><span>{t('ai_key')}</span>
              <input class="input" type="password" autoComplete="off" value={key} onInput={(e) => setKey((e.target as HTMLInputElement).value)} onChange={save} />
            </label>
            {PROVIDERS[p].keyUrl && <p class="small"><a href={PROVIDERS[p].keyUrl} target="_blank" rel="noopener">{t('ai_get_key')} ↗</a></p>}
            <p class="muted small">{t('ai_key_stored')}</p>
            <label class="field"><span>{t('ai_model')}</span>
              <input class="input" value={model} onInput={(e) => setModel((e.target as HTMLInputElement).value)} onChange={save} list="ai-models" />
              {models && <datalist id="ai-models">{models.map((m) => <option value={m} />)}</datalist>}
            </label>
            <div class="inline" style={{ flexWrap: 'wrap' }}>
              <button class="btn outline" disabled={busy != null} onClick={() => run('models', async () => { const m = await listModels(); setModels(m); return t('ai_models_found', m.length) })}>{t('ai_choose_model')}</button>
              <button class="btn outline" disabled={busy != null} onClick={() => run('test', async () => { const k = await testAi(cats()); return t('ai_test_ok', k ?? '—') })}>{busy === 'test' ? '…' : t('ai_test')}</button>
              <button class="btn" disabled={busy != null || !aiSettings.enabled} onClick={() => run('now', async () => t('ai_done', await autoCategorize(true, true)))}>{busy === 'now' ? '…' : t('ai_categorize_now')}</button>
            </div>
            {message && <p class={message.error ? 'err' : 'muted'}>{message.text}</p>}
            {aiSettings.lastStatus && <p class="muted small">{aiSettings.lastStatus}</p>}
            {paused && <p class="muted small">{t('ai_paused', new Intl.DateTimeFormat(locale(), { timeStyle: 'short', dateStyle: 'short' }).format(new Date(aiSettings.pausedUntil)))}</p>}
            <div class="group" style={{ marginTop: 12 }}>
              <SwitchRow emoji="📷" color={0xFF26A69A} title={t('ai_read_photos')} sub={t('ai_read_photos_text')} checked={aiSettings.readPhotos}
                onChange={(v) => { aiSettings.readPhotos = v; refresh() }} />
              <SwitchRow emoji="🏪" color={0xFFFFA726} title={t('ai_send_shops')} sub={t('ai_send_shops_text')} checked={aiSettings.sendShopNames}
                onChange={(v) => { aiSettings.sendShopNames = v; refresh() }} />
            </div>
            <p class="muted small">{t('ai_privacy')}</p>
          </>
        )}
      </main>
    </>
  )
}
