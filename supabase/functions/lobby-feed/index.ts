// Supabase Edge Function for the lobby display: news headlines, market quotes,
// sport/economy stories and "born today".
// Deploy under the name "lobby-feed". No secrets needed.

const ynetRss = (id: number) => `https://www.ynet.co.il/Integration/StoryRss${id}.xml`
const UA = { 'User-Agent': 'Mozilla/5.0' }
// Current "born today" source (the old AppDeploy site). Hebrew Wikipedia is the backup.
const BORN_API = 'https://api-v2.appdeploy.ai/app/e52860b99a4f4b8c84/api/born-today'
const WIKI_API = 'https://he.wikipedia.org/w/api.php'
const WIKI_UA = { 'User-Agent': 'LobbyDisplay/1.0' }

// Order here is the order on screen
const SYMBOLS = [
  { symbol: 'TA35.TA',   label: 'ת"א 35' },
  { symbol: '^TA125.TA', label: 'ת"א 125' },
  { symbol: '^GSPC',     label: 'S&P 500' },
  { symbol: '^IXIC',     label: 'נאסד"ק' },
  { symbol: '^DJI',      label: "דאו ג'ונס" },
  { symbol: '^GDAXI',    label: 'דאקס' },
  { symbol: 'USDILS=X',  label: 'דולר' },
  { symbol: 'EURILS=X',  label: 'יורו' },
  { symbol: 'GBPILS=X',  label: 'ליש"ט' },
]

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

async function get(url: string, headers = UA, timeout = 8000) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeout) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res
}

const decode = (s: string) => s
  .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

async function fetchRss(id: number) {
  const xml = await (await get(`${ynetRss(id)}?t=${Date.now()}`)).text()
  const tag = (block: string, name: string) =>
    new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`).exec(block)?.[1].trim() ?? ''
  return xml.split('<item>').slice(1).map(block => ({
    title: decode(tag(block, 'title')),
    at: Date.parse(tag(block, 'pubDate')) || null,
    html: tag(block, 'description'),
  })).filter(i => i.title)
}

const fetchNews = async () =>
  (await fetchRss(2)).slice(0, 20).map(({ title, at }) => ({ title, at }))

const fetchStories = async (id: number) =>
  (await fetchRss(id)).slice(0, 3).map(({ title, html }) => ({
    title,
    description: decode(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim(),
    image: /<img[^>]+src=["']([^"']+)["']/i.exec(html)?.[1] ?? null,
  }))

// ─── Born today ──────────────────────────────────────────────────────────────
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
// Not for a building lobby
const EXCLUDE = /היטלר|סטלין|סטאלין|מוסוליני|הימלר|גבלס|אייכמן|גרינג|נאצי|טרוריסט|מחבל|רוצח/

// Today's date in Israel, e.g. { day: 23, month: 12 }
function israelDay() {
  const [, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' })
    .format(new Date()).split('-').map(Number)
  return { day, month }
}

const plain = (s: string) => s
  .replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, '')
  .replace(/\{\{[^}]*\}\}/g, '')
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
  .replace(/'{2,}/g, '')

async function bornFromWikipedia() {
  const { day, month } = israelDay()
  const wiki = async (params: Record<string, string>) => {
    const query = new URLSearchParams({ format: 'json', formatversion: '2', ...params })
    return (await get(`${WIKI_API}?${query}`, WIKI_UA)).json()
  }

  const page = await wiki({ action: 'parse', prop: 'wikitext', page: `${day} ב${MONTHS[month - 1]}` })
  const section = page.parse.wikitext.split(/^==\s*נולדו\s*==/m)[1]?.split(/^==[^=]/m)[0] ?? ''

  const people = section.split('\n').flatMap((line: string) => {
    const m = /^\*\s*\[\[(\d{4})\]\]\s*[–-]\s*\[\[([^\]|]+)(?:\|([^\]]*))?\]\](.*)$/.exec(line)
    if (!m || Number(m[1]) < 1800 || EXCLUDE.test(line)) return []
    const [, year, title, label, rest] = m
    const description = plain(rest)
      .replace(/\((?:נפטר|נהרג|נרצח|נספה|מת)[^)]*\)/g, '')
      .replace(/^[\s,–-]+|[\s,]+$/g, '')
    return [{ title, name: label || title, description, birth_year: Number(year) }]
  })

  // Rank by how many languages have an article: a good measure of how well known
  const scored: any[] = []
  for (let i = 0; i < people.length; i += 50) {
    const batch = people.slice(i, i + 50)
    const data = await wiki({
      action: 'query', redirects: '1', prop: 'pageimages|langlinkscount',
      piprop: 'thumbnail', pithumbsize: '960', pilimit: '50',
      titles: batch.map((p: any) => p.title).join('|'),
    })
    const renamed = new Map<string, string>(
      [...(data.query.normalized ?? []), ...(data.query.redirects ?? [])].map((r: any) => [r.from, r.to]))
    const pages = new Map<string, any>(data.query.pages.map((p: any) => [p.title, p]))
    for (const person of batch) {
      let title = person.title
      while (renamed.has(title) && renamed.get(title) !== title) title = renamed.get(title)!
      const info = pages.get(title)
      if (!info?.thumbnail) continue
      scored.push({
        name: person.name, description: person.description, birth_year: person.birth_year,
        image_url: info.thumbnail.source, score: info.langlinkscount ?? 0,
      })
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 6).map(({ score, ...p }) => p)
}

let born: { key: string; list: unknown[] } | null = null

async function fetchBorn() {
  const { day, month } = israelDay()
  const key = `${day}/${month}`
  if (born?.key === key) return born.list
  let list: unknown[] = []
  try {
    const data = await (await get(BORN_API, UA, 15000)).json()
    if (Array.isArray(data)) list = data
  } catch { /* fall back below */ }
  if (!list.length) list = await bornFromWikipedia()
  if (list.length) born = { key, list }
  return list
}

async function fetchQuote({ symbol, label }: { symbol: string; label: string }) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`
  const meta = (await (await get(url)).json()).chart.result[0].meta
  const price = meta.regularMarketPrice
  const prev = meta.chartPreviousClose ?? meta.previousClose
  return {
    symbol,
    label,
    price,
    change: prev ? ((price - prev) / prev) * 100 : null,
    time: meta.regularMarketTime ? meta.regularMarketTime * 1000 : null,
  }
}

async function build() {
  const none = () => []
  const [news, sport, economy, bornToday, quotes] = await Promise.all([
    fetchNews().catch(none),
    fetchStories(3).catch(none),
    fetchStories(6).catch(none),
    fetchBorn().catch(none),
    Promise.allSettled(SYMBOLS.map(fetchQuote)),
  ])
  const market = quotes.flatMap(q => (q.status === 'fulfilled' && q.value.price ? [q.value] : []))
  return { news, market, sport, economy, born: bornToday }
}

// Keep results for a minute so several screens don't hammer the sources
let cache: { at: number; data: Awaited<ReturnType<typeof build>> } | null = null

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (!cache || Date.now() - cache.at > 60_000) {
    const data = await build()
    cache = { at: data.news.length && data.market.length ? Date.now() : 0, data }
  }
  return Response.json(cache.data, { headers: CORS })
})
