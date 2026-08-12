// utils/request.js
// 数据获取统一入口：云函数 → 直连东方财富（免费API）→ 演示数据 三级降级
const { RANGES, OZ_TO_GRAM, SOURCES } = require('./config')
const { buildMock } = require('./mock')

function request(url) {
  return new Promise((resolve, reject) => {
    wx.request({
      url,
      timeout: 12000,
      success: (r) => (r.statusCode === 200 ? resolve(r.data) : reject(new Error('HTTP ' + r.statusCode))),
      fail: reject
    })
  })
}

/**
 * 云函数获取（生产推荐）
 */
function fetchViaCloud() {
  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({ name: 'getGold' })
      .then(res => {
        const r = res && res.result
        if (r && r.code === 0 && r.data) resolve(r)
        else reject(new Error('cloud result invalid'))
      })
      .catch(reject)
  })
}

function daysAgo(n) {
  const d = new Date(Date.now() - n * 86400000)
  const p = x => (x < 10 ? '0' + x : '' + x)
  return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate())
}

// 东财K线 → [{t, v}]
async function emKline(klt, begDays, maxPoints) {
  const url = `${SOURCES.emKline}&klt=${klt}&beg=${daysAgo(begDays)}&end=20500101&lmt=${maxPoints}`
  const json = await request(url)
  const klines = json && json.data && json.data.klines
  if (!klines || !klines.length) return []
  return klines.slice(-maxPoints).map(line => {
    const c = line.split(',')
    const t = new Date(c[0].replace(/-/g, '/')).getTime()
    return { t, v: parseFloat(c[2]) }
  })
}

// 东财实时报价（人民币/克）
async function emQuote() {
  const json = await request(SOURCES.emQuote)
  const d = json && json.data
  if (!d) throw new Error('em quote empty')
  const div = Math.pow(10, d.f59 || 2)
  return {
    price: d.f43 / div, high: d.f44 / div, low: d.f45 / div, open: d.f46 / div,
    prev: d.f60 / div, change: d.f169 / div, changePct: (d.f170 || 0) / 100,
    updatedAt: d.f86 ? d.f86 * 1000 : Date.now()
  }
}

// 美元/盎司（辅助展示）
async function usdPrice() {
  const j = await request(SOURCES.goldApi)
  const v = j && j.price
  if (!(v > 0)) throw new Error('gold-api fail')
  return v
}

/**
 * 直连模式：并发拉取全部周期 + 报价，组装统一结构
 */
async function directFetch() {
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
  if (!series['1d'] || !series['1d'].length) throw new Error('no 1d data')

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
        fx,
        updatedAt: quote.updatedAt,
        source: 'eastmoney',
        isMock: false
      },
      series
    }
  }
}

/**
 * 统一入口
 */
async function fetchGoldData() {
  // 1. 云函数（生产推荐）
  const app = getApp()
  if (app && app.globalData && app.globalData.cloudReady) {
    try {
      return await fetchViaCloud()
    } catch (e) {
      console.warn('[gold] cloud failed, fallback direct', e)
    }
  }
  // 2. 直连东方财富免费接口（开发调试可用；真机发布建议配置云函数代理）
  try {
    return await directFetch()
  } catch (e) {
    console.warn('[gold] direct failed, fallback mock', e)
  }
  // 3. 演示数据兜底
  return buildMock()
}

module.exports = { fetchGoldData, directFetch }
