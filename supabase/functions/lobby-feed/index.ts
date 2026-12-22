// Supabase Edge Function: news headlines + market quotes for the lobby ticker.
// Deploy under the name "lobby-feed". No secrets needed.

const YNET_RSS = 'https://www.ynet.co.il/Integration/StoryRss2.xml'
const UA = { 'User-Agent': 'Mozilla/5.0' }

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

async function get(url: string) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res
}

async function fetchNews() {
  const xml = await (await get(`${YNET_RSS}?t=${Date.now()}`)).text()
  const tag = (block: string, name: string) =>
    new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`).exec(block)?.[1].trim() ?? ''
  return xml.split('<item>').slice(1)
    .map(block => ({ title: tag(block, 'title'), at: Date.parse(tag(block, 'pubDate')) || null }))
    .filter(i => i.title)
    .slice(0, 20)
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
  const [news, quotes] = await Promise.all([
    fetchNews().catch(() => []),
    Promise.allSettled(SYMBOLS.map(fetchQuote)),
  ])
  const market = quotes.flatMap(q => (q.status === 'fulfilled' && q.value.price ? [q.value] : []))
  return { news, market }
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
