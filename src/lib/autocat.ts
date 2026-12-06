// Automatic categories (Android: ProductDictionary, MerchantCategories, ShopKind, OpenFoodFacts, SharedCatalog,
// AutoCategorizer). Every item without a category gets a guess (source AUTO); my rules and choices always win.
// Layers, each only for what the earlier ones left: the kind of shop (restaurant, cafe, bar, delivery),
// the built-in dictionary, the shared GdePare catalog, Open Food Facts by barcode, a one-item receipt named
// after the shop, pharmacy. (AI: see ai.ts.)
import { all, one, run, write, scalar } from './db'
import { toLatin } from './serbian'
import productDictionary from '../data/product-dictionary.json'
import merchantDictionary from '../data/merchant-categories.json'
import { aiSettings, categorize, classifyShops, pauseAfter } from './ai'
import { cleanShop } from './money'
import { queueCorrection } from './catalogShare'

// ---- Built-in dictionary (the same data as on Android) ----

/** (stem, exact, key), longest first. A stem ending in "=" must be the whole word. */
const stems: [string, boolean, string][] = (productDictionary.entries as [string, string][])
  .map(([s, k]): [string, boolean, string] => (s.endsWith('=') ? [s.slice(0, -1), true, k] : [s, false, k]))
  .sort((a, b) => b[0].length - a[0].length)

/** Lower-case Latin without diacritics, letters and digits only. */
export function simplify(name: string): string {
  return toLatin(name).toLowerCase().replace(/đ/g, 'dj').replace(/[čć]/g, 'c').replace(/š/g, 's').replace(/ž/g, 'z')
    .replace(/[^a-z0-9]+/g, ' ').trim()
}

/** Stable category key for a product name, or null. The first word that matches decides; the longest stem wins. */
export function dictionaryKey(name: string): string | null {
  const text = simplify(name)
  if (!text) return null
  const multi = stems.find(([s]) => s.includes(' ') && ` ${text} `.includes(` ${s}`))
  if (multi) return multi[2]
  for (const word of text.split(' ')) {
    if (word.length < 2 || /^\d+$/.test(word)) continue
    const hit = stems.find(([s, exact]) => !s.includes(' ') && (exact ? word === s : word.startsWith(s)))
    if (hit) return hit[2]
  }
  return null
}

// ---- Shop names ----

export function normalizeMerchant(merchant: string): string {
  return toLatin(merchant).toLowerCase().replace(/[^\p{L}&+ ]/gu, ' ').replace(/\s+/g, ' ').trim()
}

const merchants = merchantDictionary.entries as [string, string][]

/** Starter category name for a shop name; short fragments (≤ 4 letters) only as whole words. */
export function guessShopName(merchant: string): string | null {
  const words = ' ' + normalizeMerchant(merchant) + ' '
  return merchants.find(([k]) => words.includes(` ${k} `) || (k.length > 4 && words.includes(` ${k}`)))?.[1] ?? null
}

export type ShopKind = 'RESTAURANT' | 'FAST_FOOD' | 'CAFE' | 'DELIVERY' | 'BAR' | 'PHARMACY'
/** The word given to the AI (never the shop's name). */
const KIND_HINT: Record<ShopKind, string> = { RESTAURANT: 'restaurant', FAST_FOOD: 'fast food place', CAFE: 'cafe', DELIVERY: 'food delivery', BAR: 'bar', PHARMACY: 'pharmacy' }
const KIND_BY_GUESS: Record<string, ShopKind> = {
  'Restaurants': 'RESTAURANT', 'Fast food': 'FAST_FOOD', 'Coffee': 'CAFE', 'Food delivery': 'DELIVERY', 'Bars & nightlife': 'BAR', 'Pharmacy': 'PHARMACY',
}

/**
 * The first name the shop dictionary knows decides; a delivery service (Wolt, Glovo) only when no other
 * name is known: "Wolt market" is a grocery shop, a restaurant's receipt brought by Wolt is a restaurant's.
 */
export function shopKind(names: (string | null)[]): ShopKind | null {
  const guesses = names.flatMap((n) => { const g = n ? guessShopName(n) : null; return g ? [g] : [] })
  const chosen = guesses.find((g) => KIND_BY_GUESS[g] !== 'DELIVERY') ?? guesses[0]
  return chosen ? KIND_BY_GUESS[chosen] ?? null : null
}

/** The shop dictionary knows one of the names: no need to ask the AI what kind of place it is. */
export function shopKnown(names: (string | null)[]): boolean {
  return names.some((n) => n != null && guessShopName(n) != null)
}

const coffeeWords = /(^|[^\p{L}])(espres+o|kafa|kafe|coffee|cappuc+ino|kapu[cč]ino|latte|macchiato|makijato|americano|flat white|nescafe|turska kafa|domaća kafa)/iu
const drinkWords = /(^|[^\p{L}])(coca|cola|pepsi|sprite|fanta|schweppes|tonic|tonik|voda|water|rosa|knjaz|sok|juice|limunad|lemonad|cedevita|guarana|red ?bull|ice ?tea|ledeni|čaj|caj|tea|pivo|beer|lager|jelen|lav|zaječarsk|nik[sš]i[cć]|heineken|tuborg|vino|wine|prosecco|spritz|aperol|negroni|mojito|koktel|cocktail|margarita|rakij|šljivovic|sljivovic|gin|vodka|whisk|viski|rum|tequila|j[aä]ger|liker|campari|martini|shot)/iu

const isCoffee = (name: string) => coffeeWords.test(normalizeMerchant(name))
function isDrink(name: string): boolean {
  const k = dictionaryKey(name)
  return k === 'groceries.drinks' || k === 'groceries.alcohol' || drinkWords.test(normalizeMerchant(name))
}

/** Category key for an item from this kind of place, or null when the product itself should decide. */
export function shopKindKey(kind: ShopKind, itemName: string): string | null {
  switch (kind) {
    case 'DELIVERY': return 'cafes_restaurants.food_delivery'
    case 'BAR': return 'entertainment.bars_nightlife'
    case 'PHARMACY': return null
    default:
      if (isCoffee(itemName)) return 'cafes_restaurants.coffee'
      if (isDrink(itemName)) return 'cafes_restaurants.drinks'
      return kind === 'FAST_FOOD' ? 'cafes_restaurants.fast_food' : kind === 'CAFE' ? 'cafes_restaurants.coffee' : 'cafes_restaurants.restaurants'
  }
}

// ---- Open Food Facts ----

const OFF_TAGS: [RegExp, string][] = ([
  ['protein-powders|bodybuilding|sports-nutrition|dietary-supplements-for-sport', 'training.sports_nutrition'],
  ['pet-food|dog-food|cat-food', 'pets'],
  ['alcoholic-beverages|beers|wines|spirits|liqueurs|ciders', 'groceries.alcohol'],
  ['dairy-drinks|milks|flavoured-milks|cheeses|yogurts|dairies|butters|creams|eggs|kefir', 'groceries.dairy_eggs'],
  ['fishes|fish|seafood|tunas|salmons|canned-fishes|sardines|shrimps', 'groceries.fish_seafood'],
  ['meats|hams|sausages|poultry|chickens|beef|pork|salamis', 'groceries.meat'],
  ['frozen-foods|frozen', 'groceries.frozen_food'],
  ['chocolates|confectioneries|candies|biscuits|cakes|sweet-snacks|salty-snacks|chips|crisps|nuts|snacks|ice-creams|desserts|spreads|honeys', 'groceries.sweets_snacks'],
  ['breads|bakery|viennoiseries|pastries', 'groceries.bread_bakery'],
  ['waters|juices|sodas|soft-drinks|coffees|teas|energy-drinks|beverages|plant-based-milks', 'groceries.drinks'],
  ['pastas|rices|flours|breakfast-cereals|cereals|buckwheat|groats|grains|legumes-and-their-products', 'groceries.grains_pasta'],
  ['sauces|pestos|condiments|canned|jams|ketchup|mayonnaises|mustards|pickles', 'groceries.sauces_canned'],
  ['oils|vegetable-oils|olive-oils|salts|sugars|spices|vinegars|baking', 'groceries.spices_oils'],
  ['fruits|fresh-fruits', 'groceries.fruits'],
  ['vegetables|fresh-vegetables|potatoes|mushrooms', 'groceries.vegetables'],
] as [string, string][]).map(([p, k]) => [new RegExp(`^(${p})$|-(${p})$`), k])

/** The most specific Open Food Facts category tag we can map; untranslated tags go through the dictionary. */
export function offKey(tags: string[]): string | null {
  for (const t of [...tags].reverse()) {
    const tag = t.slice(t.indexOf(':') + 1).toLowerCase()
    const hit = OFF_TAGS.find(([re]) => re.test(tag))
    if (hit) return hit[1]
  }
  for (const t of [...tags].reverse()) { const k = dictionaryKey(t.slice(t.indexOf(':') + 1)); if (k) return k }
  return null
}

/** Only the barcode is sent. Null: network trouble (try later); found=false: unknown barcode. */
async function offLookup(gtin: string): Promise<{ found: boolean; name: string | null; tags: string[]; raw: string } | null> {
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${gtin}.json?fields=product_name,categories_tags`)
    if (r.status === 404) return { found: false, name: null, tags: [], raw: '' }
    if (!r.ok) return null
    const raw = await r.text()
    const j = JSON.parse(raw) as { status?: number; product?: { product_name?: string; categories_tags?: string[] } }
    if (j.status !== 1 || !j.product) return { found: false, name: null, tags: [], raw }
    return { found: true, name: j.product.product_name?.trim() || null, tags: j.product.categories_tags ?? [], raw }
  } catch { return null }
}

// ---- Shared catalog (read-only on the web) ----

const CATALOG_URLS = [
  'https://cdn.jsdelivr.net/gh/Fortunato28/gdepare-catalog@main/v1/products.json',
  'https://raw.githubusercontent.com/Fortunato28/gdepare-catalog/main/v1/products.json',
]
const CATALOG_FETCHED = 'gdepare.catalogFetched'

/** The whole catalog, at most once a day: no request tells which product was bought. */
async function refreshCatalog(): Promise<void> {
  let last = 0
  try { last = Number(localStorage.getItem(CATALOG_FETCHED) ?? 0) } catch { /* */ }
  if (Date.now() - last < 86_400_000) return
  for (const url of CATALOG_URLS) {
    try {
      const r = await fetch(url)
      if (!r.ok) continue
      const j = await r.json() as { products?: { name?: string; gtin?: string; category?: string }[] }
      if (!Array.isArray(j.products)) continue
      const now = Date.now()
      write(() => {
        run("DELETE FROM products WHERE source = 'CATALOG'")
        for (const p of j.products!.slice(0, 200_000)) {
          if (!p.category) continue
          run("INSERT INTO products (gtin, normalizedName, source, categoryKey, productName, payload, updatedAt) VALUES (?, ?, 'CATALOG', ?, NULL, ?, ?)",
            [p.gtin ?? null, p.name ?? null, p.category, JSON.stringify(p), now])
        }
      })
      try { localStorage.setItem(CATALOG_FETCHED, String(now)) } catch { /* */ }
      return
    } catch { /* next */ }
  }
}

// ---- The run ----

interface Item { id: number; name: string; normalizedName: string | null; gtin: string | null; itemCount: number; receiptId: number; categoryId: number | null; categorySource: string | null }

const keyCache = new Map<string, number | null>()
/** Category for a stable key; a missing or archived subcategory falls back to its parent. */
function categoryForKey(key: string): number | null {
  if (keyCache.has(key)) return keyCache.get(key)!
  const byKey = (k: string) => { const v = scalar('SELECT id FROM categories WHERE stableKey = ? AND archived = 0 LIMIT 1', [k]); return v == null ? null : Number(v) }
  const id = byKey(key) ?? (key.includes('.') ? byKey(key.slice(0, key.lastIndexOf('.'))) : null)
  keyCache.set(key, id)
  return id
}

function categoryByName(name: string): number | null {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  const v = scalar(`SELECT id FROM categories WHERE archived = 0 AND (name = ? OR stableKey = ? OR stableKey LIKE '%.' || ?)
    ORDER BY (name = ?) DESC, parentId IS NOT NULL LIMIT 1`, [name, slug, slug, name])
  return v == null ? null : Number(v)
}

function stableKeyOf(categoryId: number): string {
  return String(scalar(`SELECT COALESCE(c.stableKey, p.stableKey) FROM categories c LEFT JOIN categories p ON p.id = c.parentId WHERE c.id = ?`, [categoryId]) ?? '')
}

const SHOP_PREFIX = 'shop:'
const SHOP_SOURCE = 'AI_SHOP'

/** Fills [kinds] for receipts whose shop the dictionary didn't know, from cached or new AI answers. */
async function classifyUnknownShops(kinds: Map<number, ShopKind | null>, shopName: Map<number, string>, aiUsable: boolean) {
  const ask = new Map<string, number[]>()
  for (const [rid, name] of shopName) {
    if (kinds.get(rid)) continue
    const cached = one<{ categoryKey: string | null }>('SELECT categoryKey FROM products WHERE normalizedName = ? AND source = ? LIMIT 1',
      [SHOP_PREFIX + normalizeMerchant(name), SHOP_SOURCE])
    if (cached) kinds.set(rid, (cached.categoryKey as ShopKind | null) ?? null)
    else ask.set(name, [...(ask.get(name) ?? []), rid])
  }
  if (!ask.size || !aiUsable) return
  try {
    const entries = [...ask]
    for (let i = 0; i < entries.length; i += 40) {
      const batch = entries.slice(i, i + 40)
      const answers = await classifyShops(batch.map(([n]) => n))
      write(() => batch.forEach(([name], j) => {
        if (!answers.has(j)) return // not answered: asked again next time
        run('INSERT INTO products (normalizedName, source, categoryKey, productName, updatedAt) VALUES (?, ?, ?, ?, ?)',
          [SHOP_PREFIX + normalizeMerchant(name), SHOP_SOURCE, answers.get(j) ?? null, name, Date.now()])
      }))
      batch.forEach(([, rids], j) => { if (answers.has(j)) rids.forEach((r) => kinds.set(r, answers.get(j) ?? null)) })
    }
  } catch (e) {
    aiSettings.pausedUntil = Date.now() + pauseAfter(e)
    aiSettings.lastStatus = 'Error: ' + (e instanceof Error ? e.message : String(e))
  }
}

let running: Promise<number> | null = null

/** Gives every item without a category a guess. Returns how many got one. One run at a time. */
export function autoCategorize(online = navigator.onLine, forceAi = false): Promise<number> {
  running ??= (async () => {
    keyCache.clear()
    let done = 0
    const changes: [number, number, boolean][] = [] // item, category, replace an automatic one
    const set = (item: Item, key: string | null, replace = false) => {
      if (!key) return false
      const c = categoryForKey(key)
      if (c == null) return false
      changes.push([item.id, c, replace])
      done++
      return true
    }
    if (online) await refreshCatalog()

    // The kind of shop first (empty and automatic items only).
    const candidates = all<Item>(`SELECT i.id, i.name, i.normalizedName, i.gtin, 1 AS itemCount, i.receiptId, i.categoryId, i.categorySource
      FROM items i JOIN receipts r ON r.id = i.receiptId WHERE r.deletedAt IS NULL AND (i.categoryId IS NULL OR i.categorySource = 'AUTO')`)
    const kinds = new Map<number, ShopKind | null>()
    const shopName = new Map<number, string>()
    const sendNames = aiSettings.sendShopNames
    for (const rid of new Set(candidates.map((c) => c.receiptId))) {
      const n = one<{ store: string | null; company: string | null; note: string | null }>(`SELECT s.name AS store, m.name AS company, r.note
        FROM receipts r LEFT JOIN stores s ON s.id = r.storeId LEFT JOIN merchants m ON m.id = s.merchantId WHERE r.id = ?`, [rid])
      kinds.set(rid, n ? shopKind([n.store, n.note, n.company]) : null)
      // The shop's name for the AI, only if I allowed it (the tax office's names; my notes never).
      const name = n ? cleanShop(n.store) ?? n.company?.trim() : null
      if (sendNames && name && !(n && shopKnown([n.store, n.note, n.company]))) shopName.set(rid, name)
    }
    // Shops the dictionary doesn't know: the AI tells what kind of place they are (asked once per shop).
    if (sendNames && aiSettings.enabled) await classifyUnknownShops(kinds, shopName, online && (forceAi || Date.now() >= aiSettings.pausedUntil))
    const handled = new Set<number>()
    for (const item of candidates) {
      const kind = kinds.get(item.receiptId)
      if (!kind) continue
      const key = shopKindKey(kind, item.name)
      if (!key) continue
      if (item.categoryId == null) { if (set(item, key)) handled.add(item.id) } else {
        // An automatic category already of this kind of place stays; a product-only guess is replaced.
        const cur = stableKeyOf(item.categoryId)
        if (cur.startsWith('cafes_restaurants') || cur.startsWith('entertainment')) continue
        const c = categoryForKey(key)
        if (c != null && c !== item.categoryId) { changes.push([item.id, c, true]); done++ }
      }
    }

    const items = all<Item>(`SELECT i.id, i.name, i.normalizedName, i.gtin, (SELECT COUNT(*) FROM items x WHERE x.receiptId = i.receiptId) AS itemCount,
      i.receiptId, i.categoryId, i.categorySource FROM items i JOIN receipts r ON r.id = i.receiptId WHERE i.categoryId IS NULL AND r.deletedAt IS NULL`)
      .filter((i) => !handled.has(i.id))
    const left: Item[] = []
    for (const item of items) {
      if (set(item, dictionaryKey(item.name))) continue
      const fromCatalog = (item.gtin ? one<{ categoryKey: string | null }>("SELECT categoryKey FROM products WHERE gtin = ? AND source = 'CATALOG' LIMIT 1", [item.gtin]) : null)
        ?? (item.normalizedName ? one<{ categoryKey: string | null }>("SELECT categoryKey FROM products WHERE normalizedName = ? AND source = 'CATALOG' LIMIT 1", [item.normalizedName]) : null)
      if (set(item, fromCatalog?.categoryKey ?? null)) continue
      left.push(item)
    }

    // Open Food Facts by barcode (answers cached in products, a miss too).
    const afterOff: Item[] = []
    for (const item of left) {
      const gtin = item.gtin && /^\d{8,14}$/.test(item.gtin) ? item.gtin : null
      if (!gtin) { afterOff.push(item); continue }
      let cached = one<{ categoryKey: string | null }>("SELECT categoryKey FROM products WHERE gtin = ? AND source = 'OFF' LIMIT 1", [gtin])
      if (!cached && online) {
        const a = await offLookup(gtin)
        if (a) {
          const key = offKey(a.tags) ?? (a.name ? dictionaryKey(a.name) : null)
          write(() => run("INSERT INTO products (gtin, normalizedName, source, categoryKey, productName, payload, updatedAt) VALUES (?, ?, 'OFF', ?, ?, ?, ?)",
            [gtin, item.normalizedName, key, a.name, a.raw.slice(0, 20_000) || null, Date.now()]))
          cached = { categoryKey: key }
        }
      }
      if (!set(item, cached?.categoryKey ?? null)) afterOff.push(item)
    }
    // A one-item receipt named after the shop ("Sportska akademija").
    for (const item of afterOff) {
      if (item.itemCount !== 1) continue
      const name = guessShopName(item.name)
      const c = name ? categoryByName(name) : null
      if (c != null) { changes.push([item.id, c, false]); done++; handled.add(item.id) }
    }
    // AI for the rest, by name: cached answers first, then one request per 40 new names (only names are sent,
    // plus the kind of shop as a hint; my own earlier choices go along as examples).
    const ask = new Map<string, Item[]>()
    if (aiSettings.enabled) {
      for (const item of afterOff) {
        if (handled.has(item.id) || !item.normalizedName) continue
        const cached = one<{ categoryKey: string | null }>("SELECT categoryKey FROM products WHERE normalizedName = ? AND source = 'AI' LIMIT 1", [item.normalizedName])
        if (cached) { if (set(item, cached.categoryKey)) handled.add(item.id); continue }
        ask.set(item.normalizedName, [...(ask.get(item.normalizedName) ?? []), item])
      }
      if (ask.size && online && (forceAi || Date.now() >= aiSettings.pausedUntil)) {
        const cats = all<{ k: string; label: string }>(`SELECT c.stableKey AS k, CASE WHEN p.id IS NULL THEN c.name ELSE p.name || ' › ' || c.name END AS label
          FROM categories c LEFT JOIN categories p ON p.id = c.parentId WHERE c.stableKey IS NOT NULL AND c.archived = 0 ORDER BY c.stableKey`).map((c): [string, string] => [c.k, c.label])
        const examples = all<{ n: string; k: string }>(`SELECT r.pattern AS n, COALESCE(c.stableKey, p.stableKey) AS k FROM category_rules r
          JOIN categories c ON c.id = r.categoryId LEFT JOIN categories p ON p.id = c.parentId
          WHERE r.pattern NOT LIKE 'wallet:%' AND COALESCE(c.stableKey, p.stableKey) IS NOT NULL
          AND EXISTS (SELECT 1 FROM items i JOIN receipts x ON x.id = i.receiptId WHERE i.normalizedName = r.pattern AND x.status = 'FETCHED')
          ORDER BY r.createdAt DESC LIMIT 60`).map((e): [string, string] => [e.n, e.k])
        const entries = [...ask]
        try {
          for (let i = 0; i < entries.length; i += 40) {
            const batch = entries.slice(i, i + 40)
            const answers = await categorize(batch.map(([, items]) => {
              const kind = kinds.get(items[0].receiptId)
              const shop = shopName.get(items[0].receiptId)
              return items[0].name + (shop ? ` (bought at "${shop}"${kind ? `, a ${KIND_HINT[kind]}` : ''})` : kind ? ` (bought at a ${KIND_HINT[kind]})` : '')
            }), cats, examples)
            write(() => batch.forEach(([name, items], j) => run("INSERT INTO products (normalizedName, source, categoryKey, productName, updatedAt) VALUES (?, 'AI', ?, ?, ?)",
              [name, answers.get(j) ?? null, items[0].name, Date.now()])))
            batch.forEach(([name, items], j) => {
              items.forEach((it) => { if (set(it, answers.get(j) ?? null)) handled.add(it.id) })
              // The AI's answer counts half in the shared catalog (real product names only).
              const k = answers.get(j)
              const c = k ? categoryForKey(k) : null
              if (c != null) queueCorrection(name, c, 'ai')
            })
          }
          aiSettings.lastStatus = `OK: ${ask.size} product(s) asked`
          aiSettings.pausedUntil = 0
        } catch (e) {
          aiSettings.pausedUntil = Date.now() + pauseAfter(e)
          aiSettings.lastStatus = 'Error: ' + (e instanceof Error ? e.message : String(e))
        }
      }
    }
    // Still unknown from a pharmacy: a pharmacy purchase.
    for (const item of afterOff) {
      if (handled.has(item.id) || kinds.get(item.receiptId) !== 'PHARMACY') continue
      set(item, 'pharmacy')
    }

    if (changes.length) write(() => {
      for (const [id, c, replace] of changes) {
        if (replace) run("UPDATE items SET categoryId = ?, categorySource = 'AUTO' WHERE id = ? AND (categoryId IS NULL OR categorySource = 'AUTO')", [c, id])
        else run("UPDATE items SET categoryId = ?, categorySource = 'AUTO' WHERE id = ? AND categoryId IS NULL", [c, id])
      }
    })
    return done
  })().finally(() => { running = null })
  return running
}
