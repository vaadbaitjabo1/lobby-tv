import { useState, useEffect, useRef } from 'react'

const YNET_RSS        = 'https://www.ynet.co.il/Integration/StoryRss2.xml'
const RSS2JSON        = url => `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(url)}`
const ALLORIGINS      = url => `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`
const REFRESH_NEWS_MS = 30 * 60 * 1000
const REFRESH_MKT_MS  =  5 * 60 * 1000
const RETRY_MS        =  3 * 60 * 1000
const CACHE_KEY       = 'lobby_news_cache'
const MARKET_EVERY    = 5   // show the market block after every N headlines

const MARKET_API = 'https://api-v2.appdeploy.ai/app/e52860b99a4f4b8c84/api/market-data'
const FX_API     = 'https://open.er-api.com/v6/latest/USD'

// Parse <item> blocks of the raw RSS: [{ title, at }] (at = publish time, ms)
function parseXmlItems(xml) {
  return xml.split('<item>').slice(1).map(block => {
    const t = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/.exec(block)
    const d = /<pubDate>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/pubDate>/.exec(block)
    const at = d ? Date.parse(d[1].trim()) : NaN
    return { title: t ? t[1].trim() : '', at: Number.isFinite(at) ? at : null }
  }).filter(i => i.title)
}

// rss2json gives pubDate as "YYYY-MM-DD HH:MM:SS" in UTC
function parseRss2jsonDate(s) {
  if (!s) return null
  const ms = Date.parse(String(s).replace(' ', 'T') + 'Z')
  return Number.isFinite(ms) ? ms : null
}

function loadCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') ?? []
    // older caches held plain strings
    return raw.map(i => (typeof i === 'string' ? { title: i, at: null } : i))
  } catch { return [] }
}
function saveCache(items) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(items))
  } catch {}
}

const MARKET_SEPARATOR = '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span style="opacity:.5">◆</span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;'

const escHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function formatQuote(q) {
  const isFX  = q.symbol.includes('ILS')
  const price = isFX
    ? '₪' + q.price.toFixed(3)
    : Math.round(q.price).toLocaleString('en-US')

  let changePart = ''
  if (q.change != null) {
    const isPos = q.change >= 0
    const arrow = isPos ? '▲' : '▼'
    const pct   = Math.abs(q.change).toFixed(1) + '%'
    const color = isPos ? '#4ade80' : '#f87171'
    changePart  = ` <span style="color:${color}">${arrow}${pct}</span>`
  }

  if (q.symbol === 'USDILS' || q.symbol === 'USDILS=X') {
    return `<span dir="ltr">${escHtml(price)}${changePart} : <span style="color:#4ade80">$</span> 💵</span>`
  }
  if (q.symbol === 'EURILS' || q.symbol === 'EURILS=X') {
    return `<span dir="ltr">${escHtml(price)}${changePart} : <span style="color:#f59e0b">€</span> 💶</span>`
  }
  const changeLeft = changePart ? changePart.trimStart() + ' ' : ''
  return `<span dir="ltr">${changeLeft}${escHtml(price)} : ${escHtml(q.label)} 📈</span>`
}

async function fetchMarket() {
  // ניסיון ראשון: AppDeploy backend (ת"א 35 + S&P + דולר + יורו)
  try {
    const data = await fetch(MARKET_API).then(r => r.json())
    if (Array.isArray(data) && data.length) return data
  } catch {}
  // fallback: שערי מטבע בלבד מ-open.er-api
  try {
    const d = await fetch(FX_API).then(r => r.json())
    if (!d?.rates?.ILS) return []
    return [
      { symbol: 'USDILS',   label: 'דולר', price: d.rates.ILS,                    change: null },
      { symbol: 'EURILS',   label: 'יורו',  price: d.rates.ILS / d.rates.EUR,      change: null },
    ]
  } catch { return [] }
}

export function useNewsTicker() {
  const [headlines,   setHeadlines]   = useState(loadCache)
  const [marketItems, setMarketItems] = useState([])
  const [marketAt,    setMarketAt]    = useState(null)
  const retryRef = useRef(null)

  async function fetchNews() {
    try {
      // ?t= busts rss2json's server-side cache (otherwise it can serve hours-old items)
      const data = await fetch(RSS2JSON(`${YNET_RSS}?t=${Date.now()}`)).then(r => r.json())
      if (data.status !== 'ok' || !data.items?.length) throw new Error('empty')
      const result = data.items
        .filter(i => i.title)
        .map(i => ({ title: i.title, at: parseRss2jsonDate(i.pubDate) }))
        .slice(0, 20)
      setHeadlines(result)
      saveCache(result)
      if (retryRef.current) { clearTimeout(retryRef.current); retryRef.current = null }
      return
    } catch {}

    try {
      const text = await fetch(ALLORIGINS(`${YNET_RSS}?t=${Date.now()}`)).then(r => r.text())
      let json
      try { json = JSON.parse(text) } catch { throw new Error('allorigins non-json') }
      const items = parseXmlItems(json.contents ?? '').slice(0, 20)
      if (!items.length) throw new Error('empty')
      setHeadlines(items)
      saveCache(items)
      if (retryRef.current) { clearTimeout(retryRef.current); retryRef.current = null }
    } catch {
      if (!retryRef.current) {
        retryRef.current = setTimeout(() => { retryRef.current = null; fetchNews() }, RETRY_MS)
      }
    }
  }

  async function refreshMarket() {
    try {
      const quotes = await fetchMarket()
      if (quotes.length) { setMarketItems(quotes.map(formatQuote)); setMarketAt(Date.now()) }
    } catch { /* טיקר ממשיך בלי שערים */ }
  }

  useEffect(() => {
    fetchNews()
    refreshMarket()
    const newsId = setInterval(fetchNews,     REFRESH_NEWS_MS)
    const mktId  = setInterval(refreshMarket, REFRESH_MKT_MS)
    return () => {
      clearInterval(newsId)
      clearInterval(mktId)
      if (retryRef.current) clearTimeout(retryRef.current)
    }
  }, [])

  // Slides: headlines, with the whole market block (indices + USD + EUR) as one slide after every 5 headlines
  const slides = []
  const marketSlide = marketItems.length
    ? { type: 'market', html: marketItems.join(MARKET_SEPARATOR), at: marketAt }
    : null
  headlines.forEach((h, i) => {
    slides.push({ type: 'news', html: escHtml(h.title), at: h.at })
    if (marketSlide && ((i + 1) % MARKET_EVERY === 0 || i === headlines.length - 1)) slides.push(marketSlide)
  })
  if (marketSlide && !headlines.length) slides.push(marketSlide)
  return slides
}
