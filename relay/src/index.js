// GdePare relay: lets the web app read a receipt from the Serbian tax office.
// Browsers may not read suf.purs.gov.rs directly (it sends no CORS headers), so this passes one request
// through. It only ever asks suf.purs.gov.rs for a receipt check link (/v/?vl=...), keeps nothing and logs
// nothing: the answer goes straight back to the app.

const HOST = 'suf.purs.gov.rs'
const MAX_BYTES = 1_000_000

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

function answer(status, body, type = 'text/plain; charset=utf-8') {
  return new Response(body, { status, headers: { ...cors, 'Content-Type': type, 'Cache-Control': 'no-store' } })
}

export function receiptLink(raw) {
  if (!raw || raw.length > 2000) return null
  let u
  try { u = new URL(raw) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  if (u.hostname.toLowerCase() !== HOST || (u.port && u.port !== '443')) return null
  if (!u.pathname.startsWith('/v') || !u.search || u.search === '?') return null
  u.protocol = 'https:'
  u.port = ''
  return u.toString()
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (request.method !== 'GET') return answer(405, 'GET only')
    const url = new URL(request.url)
    if (url.pathname !== '/receipt') return answer(404, 'GdePare relay: GET /receipt?url=<receipt QR link>')
    const link = receiptLink(url.searchParams.get('url'))
    if (!link) return answer(400, 'Not a Serbian fiscal receipt link')
    let res
    try {
      res = await fetch(link, { headers: { Accept: 'application/json', 'User-Agent': 'GdePare/1.0 (web relay)' }, redirect: 'manual' })
    } catch {
      return answer(502, 'Tax office not reachable')
    }
    const reader = res.body?.getReader()
    const chunks = []
    let size = 0
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.length
        if (size > MAX_BYTES) { await reader.cancel(); return answer(502, 'Answer too big') }
        chunks.push(value)
      }
    }
    const body = new Uint8Array(size)
    let at = 0
    for (const c of chunks) { body.set(c, at); at += c.length }
    const type = res.headers.get('Content-Type')?.includes('json') ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8'
    return answer(res.status, body, type)
  },
}
