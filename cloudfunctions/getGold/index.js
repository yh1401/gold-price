// cloudfunctions/getGold/index.js
// 金价数据代理（东方财富免费接口，国内可达，无需密钥）
//   - 主价格：上海黄金交易所 黄金T+D（118.AUTD，人民币/克）
//   - 美元/盎司：新浪 hf_XAU（带 Referer），失败降级 gold-api.com
//   - 全部 9 个周期（日/周/月/季/半年/年/3年/5年/10年），云数据库缓存 10 分钟
const cloud = require('wx-server-sdk')
const https = require('https')
const http = require('http')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const CACHE_ID = 'gold_all'
const CACHE_TTL = 10 * 60 * 1000
const OZ_TO_GRAM = 31.1034768

// 东方财富接口
const EM_QUOTE = 'https://push2.eastmoney.com/api/qt/stock/get?secid=118.AUTD&fields=f43,f44,f45,f46,f57,f58,f59,f60,f86,f169,f170'
const EM_KLINE = 'https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=118.AUTD&fqt=1&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58'

// 周期配置：klt 为东财K线周期（5/60/101日/102周/103月）
const RANGES = [
  { key: '1d',  klt: 5,   begDays: 3,    maxPoints: 210 },
  { key: '1w',  klt: 60,  begDays: 10,   maxPoints: 130 },
  { key: '1m',  klt: 101, begDays: 45,   maxPoints: 40 },
  { key: '3m',  klt: 101, begDays: 100,  maxPoints: 90 },
  { key: '6m',  klt: 101, begDays: 190,  maxPoints: 180 },
  { key: '1y',  klt: 101, begDays: 380,  maxPoints: 300 },
  { key: '3y',  klt: 102, begDays: 1100, maxPoints: 160 },
  { key: '5y',  klt: 102, begDays: 1850, maxPoints: 270 },
  { key: '10y', klt: 103, begDays: 3700, maxPoints: 130 }
]

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36'

function get(host, path, headers) {
  return new Promise((resolve, reject) => {
    const mod = host.startsWith('https') ? https : http
    const req = mod.get(host + path, { headers: { 'User-Agent': UA, ...(headers || {}) }, timeout: 12000 }, (res) => {
      if (res.statusCode !== 200) { reject(new Error('HTTP ' + res.statusCode)); return }
      let body = ''
      res.on('data', c => { body += c })
      res.on('end', () => {
        try { resolve(JSON.parse(body)) } catch (e) { reject(e) }
      })
    })
    req.on('error', reject)
    req.on('timeout', () => req.destroy(new Error('timeout')))
  })
}

function daysAgo(n) {
  const d = new Date(Date.now() - n * 86400000)
  const p = x => (x < 10 ? '0' + x : '' + x)
  return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate())
}

// 拉东财K线，返回 [{t(ms), v(收盘)}]
async function emKline(klt, begDays, maxPoints) {
  const url = `${EM_KLINE}&klt=${klt}&beg=${daysAgo(begDays)}&end=20500101&lmt=${maxPoints}`
  const json = await get('https', url)
  const klines = json && json.data && json.data.klines
  if (!klines || !klines.length) return []
  // 正序返回，取末尾 maxPoints 条
  const arr = klines.slice(-maxPoints)
  return arr.map(line => {
    const c = line.split(',')
    // 日期,开,收,高,低,量,额,振幅
    const t = /^\d{4}-\d{2}-\d{2}/.test(c[0]) ? new Date(c[0].replace(/-/g, '/')).getTime() : new Date(c[0]).getTime()
    return { t, v: parseFloat(c[2]) }
  })
}

// 实时报价：返回 { price, high, low, open, prev, change, changePct, updatedAt }
async function emQuote() {
  const json = await get('https', EM_QUOTE)
  const d = json && json.data
  if (!d) throw new Error('em quote empty')
  const div = Math.pow(10, d.f59 || 2)
  return {
    price: d.f43 / div,
    high: d.f44 / div,
    low: d.f45 / div,
    open: d.f46 / div,
    prev: d.f60 / div,
    change: d.f169 / div,
    changePct: (d.f170 || 0) / 100,
    updatedAt: d.f86 ? d.f86 * 1000 : Date.now()
  }
}

// 美元/盎司（辅助展示）：新浪 → gold-api 降级
async function usdPrice() {
  try {
    const body = await get('https', 'https://hq.sinajs.cn/list=hf_XAU', { Referer: 'https://finance.sina.com.cn' })
    const m = body && body.match(/"([^"]*)"/)
    if (m && m[1]) {
      const f = m[1].split(',')
      const v = parseFloat(f[0])
      if (v > 0) return v
    }
    throw new Error('sina parse fail')
  } catch (e) {
    const j = await get('https', 'https://api.gold-api.com/price/XAU')
    const v = j && j.price
    if (v > 0) return v
    throw new Error('gold-api fail')
  }
}

async function buildAll() {
  // 并发：报价 + 全部周期
  const [quote, usd, ...klineResults] = await Promise.all([
    emQuote(),
    usdPrice().catch(() => null),
    ...RANGES.map(rg => emKline(rg.klt, rg.begDays, rg.maxPoints).catch(() => []))
  ])

  const series = {}
  RANGES.forEach((rg, i) => {
    const pts = klineResults[i]
    if (pts && pts.length) series[rg.key] = pts
  })

  const fx = usd ? +(quote.price * OZ_TO_GRAM / usd).toFixed(4) : 0

  return {
    code: 0,
    data: {
      meta: {
        price: quote.price,
        change: quote.change,
        changePct: quote.changePct,
        usd: usd || 0,
        usdChangePct: quote.prev ? +(((quote.price - quote.prev) / quote.prev) * 100).toFixed(2) : 0,
        high: quote.high,
        low: quote.low,
        open: quote.open,
        fx: fx,
        updatedAt: quote.updatedAt,
        source: 'eastmoney',
        isMock: false
      },
      series
    }
  }
}

async function readCache() {
  try {
    const res = await db.collection('gold_cache').doc(CACHE_ID).get()
    const d = res.data
    if (d && d.ts && Date.now() - d.ts < CACHE_TTL && d.payload) return d.payload
  } catch (e) { /* 无缓存 */ }
  return null
}

async function writeCache(payload) {
  try {
    await db.collection('gold_cache').doc(CACHE_ID).set({ data: { ts: Date.now(), payload } })
  } catch (e) { /* 忽略 */ }
}

exports.main = async () => {
  const cached = await readCache()
  if (cached) return cached
  try {
    const payload = await buildAll()
    await writeCache(payload)
    return payload
  } catch (e) {
    console.error('[getGold] failed', e)
    if (cached) return { ...cached, data: { ...cached.data, meta: { ...cached.data.meta, stale: true } } }
    return { code: -1, msg: e.message }
  }
}
