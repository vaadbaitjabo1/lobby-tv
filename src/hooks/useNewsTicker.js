import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'

const YNET_RSS        = 'https://www.ynet.co.il/Integration/StoryRss2.xml'
const RSS2JSON        = url => `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(url)}`
const ALLORIGINS      = url => `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`
const REFRESH_NEWS_MS = 30 * 60 * 1000
const REFRESH_MKT_MS  =  5 * 60 * 1000
const RETRY_MS        =  3 * 60 * 1000
const CACHE_KEY       = 'lobby_news_cache'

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

const escHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Currency pairs share one slide; every index gets its own
const CURRENCIES = {
  USDILS: '<span style="color:#4ade80">$</span>',
  EURILS: '<span style="color:#f59e0b">€</span>',
  GBPILS: '<span style="color:#93c5fd">£</span>',
}
const fxKey = q => q.symbol.replace('=X', '')

const ltr = (text, style = '') =>
  `<span style="direction:ltr;unicode-bidi:isolate;display:inline-block;${style}">${text}</span>`

function changeHtml(change) {
  if (change == null) return ''
  const up = change >= 0
  return ltr(`${up ? '▲' : '▼'}${Math.abs(change).toFixed(1)}%`, `color:${up ? '#4ade80' : '#f87171'};margin-right:.4em`)
}

function indexSlide(q) {
  return {
    type: 'market',
    at: q.time,
    html: escHtml(q.label) + ltr(Math.round(q.price).toLocaleString('en-US'), 'margin-right:.6em') + changeHtml(q.change),
  }
}

function fxSlide(quotes) {
  const parts = quotes.map((q, i) =>
    `<span style="display:inline-block;${i ? 'margin-right:1.2em' : ''}">${CURRENCIES[fxKey(q)]}${ltr(q.price.toFixed(3), 'margin-right:.3em')}</span>`)
  return { type: 'market', at: null, html: parts.join('') }
}

function marketSlides(quotes) {
  const fx = quotes.filter(q => CURRENCIES[fxKey(q)])
  const slides = quotes.filter(q => !CURRENCIES[fxKey(q)]).map(indexSlide)
  if (fx.length) slides.push(fxSlide(fx))
  return slides
}

// Our Supabase Edge Function (supabase/functions/lobby-feed). Null when unavailable.
let feedRequest = null
function fetchFeed() {
  // news and market ask at the same moment on load: share one request
  if (!feedRequest) {
    feedRequest = supabase.functions.invoke('lobby-feed', { method: 'GET' })
      .then(({ data, error }) => (error ? null : data))
      .catch(() => null)
      .then(data => { feedRequest = null; return data })
  }
  return feedRequest
}

async function fetchMarket() {
  const feed = await fetchFeed()
  if (feed?.market?.length) return feed.market
  // ניסיון שני: AppDeploy backend (ת"א 35 + S&P + דולר + יורו)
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
  const [quotes,      setQuotes]      = useState([])
  const retryRef = useRef(null)

  function applyNews(items) {
    setHeadlines(items)
    saveCache(items)
    if (retryRef.current) { clearTimeout(retryRef.current); retryRef.current = null }
  }

  async function fetchNews() {
    const feed = await fetchFeed()
    if (feed?.news?.length) return applyNews(feed.news)

    try {
      // ?t= busts rss2json's server-side cache (otherwise it can serve hours-old items)
      const data = await fetch(RSS2JSON(`${YNET_RSS}?t=${Date.now()}`)).then(r => r.json())
      if (data.status !== 'ok' || !data.items?.length) throw new Error('empty')
      const result = data.items
        .filter(i => i.title)
        .map(i => ({ title: i.title, at: parseRss2jsonDate(i.pubDate) }))
        .slice(0, 20)
      applyNews(result)
      return
    } catch {}

    try {
      const text = await fetch(ALLORIGINS(`${YNET_RSS}?t=${Date.now()}`)).then(r => r.text())
      let json
      try { json = JSON.parse(text) } catch { throw new Error('allorigins non-json') }
      const items = parseXmlItems(json.contents ?? '').slice(0, 20)
      if (!items.length) throw new Error('empty')
      applyNews(items)
    } catch {
      if (!retryRef.current) {
        retryRef.current = setTimeout(() => { retryRef.current = null; fetchNews() }, RETRY_MS)
      }
    }
  }

  async function refreshMarket() {
    try {
      const result = await fetchMarket()
      const now = Date.now()
      // sources without a quote time: use the fetch time
      if (result.length) setQuotes(result.map(q => ({ ...q, time: q.time ?? now })))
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

  return {
    news:   headlines.map(h => ({ type: 'news', html: escHtml(h.title), at: h.at })),
    market: marketSlides(quotes),
  }
}
