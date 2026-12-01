// AI with the user's own key (Android: AiCategorizer, AiSettings). Off by default. Product names go to the
// chosen provider to sort them; receipt photos only if "Read receipts without a QR code" is on. The key is kept
// only in this browser on this device (it can't be hidden better in a web page) and goes only to that provider.
// Same prompts and answers as on Android, plain HTTP to each provider's public API.

export type Provider = 'ANTHROPIC' | 'OPENAI' | 'GEMINI' | 'MISTRAL' | 'DEEPSEEK' | 'OPENROUTER' | 'CUSTOM'
export const PROVIDERS: Record<Provider, { title: string; model: string; base: string; keyUrl: string }> = {
  ANTHROPIC: { title: 'Anthropic (Claude)', model: 'claude-haiku-5-5', base: 'https://api.anthropic.com', keyUrl: 'https://console.anthropic.com/settings/keys' },
  OPENAI: { title: 'OpenAI (ChatGPT)', model: 'gpt-5-mini', base: 'https://api.openai.com/v1', keyUrl: 'https://platform.openai.com/api-keys' },
  GEMINI: { title: 'Google Gemini (free tier)', model: 'auto', base: 'https://generativelanguage.googleapis.com', keyUrl: 'https://aistudio.google.com/apikey' },
  MISTRAL: { title: 'Mistral', model: 'mistral-small-latest', base: 'https://api.mistral.ai/v1', keyUrl: 'https://console.mistral.ai/api-keys' },
  DEEPSEEK: { title: 'DeepSeek', model: 'deepseek-chat', base: 'https://api.deepseek.com', keyUrl: 'https://platform.deepseek.com/api_keys' },
  OPENROUTER: { title: 'OpenRouter (many models, some free)', model: 'auto', base: 'https://openrouter.ai/api/v1', keyUrl: 'https://openrouter.ai/keys' },
  CUSTOM: { title: 'Other (OpenAI-compatible)', model: '', base: '', keyUrl: '' },
}
const AUTO = 'auto'

// ---- Settings (this device only) ----
const K = 'gdepare.ai.'
const get = (k: string): string | null => { try { return localStorage.getItem(K + k) } catch { return null } }
const set = (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(K + k); else localStorage.setItem(K + k, v) } catch { /* */ } }
export const aiSettings = {
  get provider(): Provider | null { const p = get('provider'); return p && p in PROVIDERS ? (p as Provider) : null },
  set provider(v: Provider | null) { set('provider', v) },
  get model(): string { return get('model') ?? (this.provider ? PROVIDERS[this.provider].model : '') },
  set model(v: string) { set('model', v.trim() || null) },
  get key(): string { return get('key') ?? '' },
  set key(v: string) { set('key', v.trim() || null) },
  get customBase(): string { return get('base') ?? '' },
  set customBase(v: string) { set('base', v.trim() || null) },
  get readPhotos(): boolean { return get('readPhotos') === '1' },
  /** Shop names go to the AI too (off by default): it tells what kind of place an unknown shop is. */
  get sendShopNames(): boolean { return get('sendShopNames') === '1' },
  set sendShopNames(v: boolean) { set('sendShopNames', v ? '1' : null) },
  set readPhotos(v: boolean) { set('readPhotos', v ? '1' : null) },
  get pausedUntil(): number { return Number(get('pausedUntil') ?? 0) },
  set pausedUntil(v: number) { set('pausedUntil', v ? String(v) : null) },
  get lastStatus(): string | null { return get('status') },
  set lastStatus(v: string | null) { set('status', v) },
  get autoModel(): string | null { return get('autoModel') },
  set autoModel(v: string | null) { set('autoModel', v) },
  /** On when a provider is chosen and (except a custom server) a key is given. */
  get enabled(): boolean { const p = this.provider; return p != null && (p === 'CUSTOM' ? !!this.customBase : !!this.key) && !!this.model },
  base(): string { const p = this.provider; return (p === 'CUSTOM' ? this.customBase : p ? PROVIDERS[p].base : '').replace(/\/+$/, '') },
}

export class AiError extends Error { constructor(message: string, readonly code = 0) { super(message) } }

/** How long to leave the AI alone after a failure: 429 as long as the provider says (else 1 h), others 15 min. */
export function pauseAfter(e: unknown): number {
  if (e instanceof AiError && e.code === 429) {
    const m = /retry in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:([\d.]+)s)?/i.exec(e.message)
    const ms = m ? Number(m[1] ?? 0) * 3_600_000 + Number(m[2] ?? 0) * 60_000 + Math.round(Number(m[3] ?? 0) * 1000) : 0
    return Math.min(24 * 3_600_000, Math.max(60_000, ms || 3_600_000))
  }
  return 15 * 60_000
}

const RETRY_NEXT = new Set([404, 429, 500, 502, 503, 504])
let autoCandidates: string[] | null = null

async function call(url: string, init: RequestInit): Promise<unknown> {
  let r: Response
  try { r = await fetch(url, init) } catch (e) { throw new AiError('No connection: ' + (e instanceof Error ? e.message : String(e))) }
  const body = await r.text()
  if (!r.ok) {
    let msg = body.slice(0, 200)
    try { const j = JSON.parse(body) as { error?: { message?: string } | string }; msg = (typeof j.error === 'string' ? j.error : j.error?.message) ?? msg } catch { /* */ }
    throw new AiError(`HTTP ${r.status}: ${msg}`, r.status)
  }
  try { return JSON.parse(body) } catch { throw new AiError('Not JSON: ' + body.slice(0, 100)) }
}

function headers(): Record<string, string> {
  const p = aiSettings.provider, key = aiSettings.key
  if (p === 'ANTHROPIC') return { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'content-type': 'application/json' }
  if (p === 'GEMINI') return { 'x-goog-api-key': key, 'content-type': 'application/json' }
  return { ...(key ? { Authorization: `Bearer ${key}` } : {}), 'content-type': 'application/json' }
}

/** Models the provider offers for this key. */
export async function listModels(): Promise<string[]> {
  const p = aiSettings.provider
  if (!p) return []
  const base = aiSettings.base()
  if (p === 'ANTHROPIC') {
    const j = await call(`${base}/v1/models?limit=100`, { headers: headers() }) as { data?: { id: string }[] }
    return (j.data ?? []).map((m) => m.id).sort()
  }
  if (p === 'GEMINI') {
    const j = await call(`${base}/v1beta/models?pageSize=200`, { headers: headers() }) as { models?: { name: string; supportedGenerationMethods?: string[] }[] }
    return (j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace(/^models\//, '')).sort()
  }
  const j = await call(`${base}/models`, { headers: headers() }) as { data?: { id: string }[] }
  return (j.data ?? []).map((m) => m.id).sort()
}

async function candidates(): Promise<string[]> {
  const model = aiSettings.model
  if (model !== AUTO) return [model]
  if (!autoCandidates) {
    const all = await listModels()
    const version = (id: string) => Number(/(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? 0)
    const picked = aiSettings.provider === 'GEMINI'
      ? all.filter((m) => m.startsWith('gemini-') && m.includes('flash') && !['image', 'tts', 'live', 'audio', 'embedding', 'exp'].some((b) => m.includes(b)))
        .sort((a, b) => Number(a.includes('preview')) - Number(b.includes('preview')) || Number(a.includes('lite')) - Number(b.includes('lite')) || version(b) - version(a))
      : aiSettings.provider === 'OPENROUTER' ? all.filter((m) => m.endsWith(':free')) : all
    autoCandidates = picked.slice(0, 6)
  }
  const last = aiSettings.autoModel
  const list = [...new Set([...(last && autoCandidates.includes(last) ? [last] : []), ...autoCandidates])]
  if (!list.length) throw new AiError('No free models available')
  return list
}

export let lastModel: string | null = null

async function sendTo(model: string, system: string, user: string, images: string[]): Promise<string> {
  const p = aiSettings.provider
  if (!p) throw new AiError('AI is off')
  const base = aiSettings.base()
  if (p === 'ANTHROPIC') {
    const j = await call(`${base}/v1/messages`, { method: 'POST', headers: headers(), body: JSON.stringify({
      model, max_tokens: 8000, system, output_config: { effort: 'low' },
      messages: [{ role: 'user', content: [...images.map((data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })), { type: 'text', text: user }] }],
    }) }) as { stop_reason?: string; content?: { type: string; text?: string }[] }
    if (j.stop_reason === 'refusal') throw new AiError('The model declined')
    const text = j.content?.find((c) => c.type === 'text')?.text
    if (!text) throw new AiError('Empty answer')
    return text
  }
  if (p === 'GEMINI') {
    const v = Number(/^gemini-(\d+)/.exec(model)?.[1] ?? 0)
    const j = await call(`${base}/v1beta/models/${model}:generateContent`, { method: 'POST', headers: headers(), body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [...images.map((data) => ({ inline_data: { mime_type: 'image/jpeg', data } })), { text: user }] }],
      generationConfig: { responseMimeType: 'application/json', ...(v >= 3 ? { thinkingConfig: { thinkingLevel: 'low' } } : {}) },
    }) }) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const text = j.candidates?.[0]?.content?.parts?.[0]?.text
    if (!text) throw new AiError('Empty answer')
    return text
  }
  const j = await call(`${base}/chat/completions`, { method: 'POST', headers: headers(), body: JSON.stringify({
    model,
    messages: [{ role: 'system', content: system }, images.length
      ? { role: 'user', content: [{ type: 'text', text: user }, ...images.map((d) => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${d}` } }))] }
      : { role: 'user', content: user }],
    response_format: { type: 'json_object' },
  }) }) as { choices?: { message?: { content?: string } }[] }
  const text = j.choices?.[0]?.message?.content
  if (!text) throw new AiError('Empty answer')
  return text
}

async function send(system: string, user: string, images: string[] = []): Promise<string> {
  let last: AiError | null = null
  for (const model of await candidates()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const t = await sendTo(model, system, user, images)
        lastModel = model
        if (aiSettings.model === AUTO) aiSettings.autoModel = model
        return t
      } catch (e) {
        if (!(e instanceof AiError) || !RETRY_NEXT.has(e.code)) throw e
        last = e
        if (e.code === 503 && attempt === 0) await new Promise((r) => setTimeout(r, 2000)); else break
      }
    }
  }
  throw last ?? new AiError('No model answered')
}

const jsonPart = (t: string) => { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) throw new AiError('No JSON in the answer'); return t.slice(a, b + 1) }

export const SYSTEM = `You sort products from shop receipts into spending categories. Receipts are mostly from Serbia:
names may be in Serbian Latin or Cyrillic, abbreviated ("cok." = čokolada, "Tunj." = tunjevina,
"kom." = komadi), with brands, weights and packaging ("/KOM", "500g").
For every product choose the single most specific category key from the list, judging by what
the product is. Some products say where they were bought, e.g. "(bought at a pharmacy)": use it
when the product alone is unclear (a cream bought at a pharmacy is a pharmacy or personal care
purchase; food and drinks bought at a restaurant, cafe or bar belong to that place's category).
If you are not reasonably sure, use null.
Answer with JSON only: {"results":[{"i":<product number>,"key":"<key>" or null}]}`

export const READ = `You read a photo of a shop receipt (one receipt; several photos are parts of the same long
receipt). Mostly Serbian fiscal receipts: Cyrillic or Latin, "Укупан износ" = total,
"ПФР време" = date and time, the sales point is the line "<7 digits>-<name>" under the company.
The paper may be crumpled or faded: read carefully, use the printed totals to check the items.
Give:
- shop: the sales point's name without the number code (e.g. "1006627-6775 Kadinjača" -> "Kadinjača"),
  or the shop's brand if that is all there is; as printed, keep diacritics;
- company: the company's name;
- date "YYYY-MM-DD" and time "HH:MM" of the purchase;
- invoice: the receipt number ("ПФР број рачуна", e.g. "WKBMSWKC-WKBMSWKC-138277"), only if fully readable;
- total: the amount paid, as a decimal string with a dot ("174.99"); currency: ISO code ("RSD");
- items: every product line with name as printed (without the tax label like "(Ђ)"), quantity,
  unitPrice and total as decimal strings.
Use null for anything you cannot read; never guess digits.
Answer with JSON only: {"shop":..,"company":..,"date":..,"time":..,"invoice":..,"total":..,
"currency":..,"items":[{"name":..,"quantity":..,"unitPrice":..,"total":..}]}`

export const SHOPS = `You tell what kind of place a shop is, from the name on a card payment or a receipt (mostly
Serbia; names may be cut short, in capitals, with a branch or street: "PIETRA VRACAR", "BENU 23").
Kinds: restaurant (also pizzeria, bistro, kafana), fast_food (burgers, gyros, ćevapi, pljeskavica),
cafe (coffee place), delivery (Wolt, Glovo, Mr. D), bar (bar, pub, club), pharmacy (apoteka),
other (supermarket, bakery / pekara, drugstore / drogerie, any other shop, a service, or not sure).
Choose a kind other than "other" only when the name clearly says it or it is a well-known place.
Answer with JSON only: {"results":[{"i":<shop number>,"kind":"<kind>"}]}`

const KINDS = ['RESTAURANT', 'FAST_FOOD', 'CAFE', 'DELIVERY', 'BAR', 'PHARMACY'] as const
/** Index -> kind, or null for anything else ("other") or when not sure. Unanswered indexes are missing. */
export async function classifyShops(names: string[]): Promise<Map<number, (typeof KINDS)[number] | null>> {
  const user = `Kinds: ${KINDS.map((k) => k.toLowerCase()).join(', ')}, other\n\nShops:\n` + names.map((n, i) => `${i}. ${n}\n`).join('')
  const j = JSON.parse(jsonPart(await send(SHOPS, user))) as { results?: { i?: number; kind?: string }[] }
  if (!Array.isArray(j.results)) throw new AiError('No results in the answer')
  const out = new Map<number, (typeof KINDS)[number] | null>()
  for (const r of j.results) {
    if (typeof r.i !== 'number' || r.i < 0 || r.i >= names.length) continue
    const k = (r.kind ?? '').toUpperCase()
    out.set(r.i, (KINDS as readonly string[]).includes(k) ? (k as (typeof KINDS)[number]) : null)
  }
  return out
}

/** Index -> category key (null = not sure). Only product names are sent (plus the kind of shop as a hint). */
export async function categorize(names: string[], categories: [string, string][], examples: [string, string][] = []): Promise<Map<number, string | null>> {
  const allowed = new Set(categories.map(([k]) => k))
  let user = 'Categories (key — name):\n' + categories.map(([k, l]) => `${k} — ${l}\n`).join('')
  const shown = examples.filter(([, k]) => allowed.has(k))
  if (shown.length) user += "\nThe user's own earlier choices (follow them for the same or similar products):\n" + shown.map(([n, k]) => `${n} -> ${k}\n`).join('')
  user += '\nProducts:\n' + names.map((n, i) => `${i}. ${n}\n`).join('')
  const j = JSON.parse(jsonPart(await send(SYSTEM, user))) as { results?: { i?: number; key?: string | null }[] }
  if (!Array.isArray(j.results)) throw new AiError('No results in the answer')
  const out = new Map<number, string | null>()
  for (const r of j.results) if (typeof r.i === 'number' && r.i >= 0 && r.i < names.length) out.set(r.i, r.key && allowed.has(r.key) ? r.key : null)
  return out
}

/** Decimal text (or number) -> integer units of 1/10^scale, half up; never via floating point for strings. */
function units(v: unknown, scale: number): number | null {
  if (v == null) return null
  const s = String(v).trim().replace(/\s/g, '').replace(',', '.')
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s)
  if (!m) return null
  const frac = (m[3] ?? '').padEnd(scale + 1, '0')
  let n = Number(m[2]) * 10 ** scale + Number(frac.slice(0, scale) || 0)
  if (Number(frac[scale]) >= 5) n += 1
  return m[1] ? -n : n
}

export interface ReceiptReading {
  draft: import('./receiptText').ReceiptDraft
  company: string | null
  answer: string
  model: string | null
}

/** The AI's answer about a receipt photo -> draft (Android: parseReading). Null without a total. */
export function parseReading(json: string): ReceiptReading | null {
  let o: Record<string, unknown>
  try { o = JSON.parse(json) as Record<string, unknown> } catch { return null }
  const str = (v: unknown) => { if (v == null) return null; const s = String(v).trim(); return s && s !== 'null' ? s : null }
  const total = units(str(o.total), 2)
  if (total == null || total <= 0) return null
  const items = (Array.isArray(o.items) ? o.items as Record<string, unknown>[] : []).flatMap((i) => {
    const name = str(i?.name), sum = units(str(i?.total), 2)
    if (!name || sum == null) return []
    const q = units(str(i.quantity), 3)
    const qty = q != null && q > 0 ? q : 1000
    const price = units(str(i.unitPrice), 2) ?? Math.trunc(sum * 1000 / qty)
    return [{ name: name.slice(0, 200), quantity: qty, unitPrice: price, total: sum }]
  })
  const date = str(o.date)
  const time = str(o.time)
  const currency = str(o.currency)?.toUpperCase() ?? null
  return {
    draft: {
      total, items, shop: str(o.shop)?.slice(0, 120) ?? null,
      currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
      date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
      time: time && /^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : null,
      invoiceNumber: str(o.invoice)?.slice(0, 80) ?? null,
    },
    company: str(o.company)?.slice(0, 200) ?? null,
    answer: json,
    model: null,
  }
}

/** Reads a receipt from its photos (JPEG bytes). */
export async function readReceipt(jpegs: Uint8Array[]): Promise<ReceiptReading | null> {
  const b64 = jpegs.slice(0, 4).map((j) => { let s = ''; for (let i = 0; i < j.length; i += 0x8000) s += String.fromCharCode(...j.subarray(i, i + 0x8000)); return btoa(s) })
  const r = parseReading(jsonPart(await send(READ, 'Read this receipt.', b64)))
  return r ? { ...r, model: lastModel } : null
}

/** A short test with one well-known product: the category key it chose. */
export async function testAi(categories: [string, string][]): Promise<string | null> {
  return (await categorize(['Dimljeni losos slajs 100g'], categories)).get(0) ?? null
}
