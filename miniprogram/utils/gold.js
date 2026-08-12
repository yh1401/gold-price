// utils/gold.js
// 金价数据处理：解析、换算、统计、格式化
const { OZ_TO_GRAM } = require('./config')

/**
 * 将美元/盎司换算为人民币/克
 */
function usdToCnyPerGram(usdPerOz, fx) {
  if (!usdPerOz || !fx) return 0
  return usdPerOz * fx / OZ_TO_GRAM
}

/**
 * 解析 Yahoo chart API 返回 → [{ t: 时间戳ms, v: 美元/盎司 }]
 * 自动过滤 null 值
 */
function parseYahooSeries(chart, maxPoints) {
  if (!chart || !chart.result || !chart.result.length) return []
  const r = chart.result[0]
  const ts = r.timestamp || []
  const closes = (r.indicators && r.indicators.quote && r.indicators.quote[0] && r.indicators.quote[0].close) || []
  const points = []
  for (let i = 0; i < ts.length; i++) {
    const v = closes[i]
    if (v == null || isNaN(v) || v <= 0) continue
    points.push({ t: ts[i] * 1000, v: v })
  }
  // 3年用 5y 数据截取最近 3 年
  if (maxPoints && maxPoints === 160) {
    const cut = Date.now() - 3 * 365 * 24 * 3600 * 1000
    while (points.length && points[0].t < cut) points.shift()
  }
  return points
}

/**
 * 区间统计
 */
function statsOf(points) {
  if (!points || points.length < 2) {
    return { change: 0, changePct: 0, high: 0, low: 0, first: 0, last: 0, highT: null, lowT: null, days: 0 }
  }
  let high = -Infinity, low = Infinity, highT = null, lowT = null
  for (const p of points) {
    if (p.v > high) { high = p.v; highT = p.t }
    if (p.v < low) { low = p.v; lowT = p.t }
  }
  const first = points[0].v
  const last = points[points.length - 1].v
  return {
    change: last - first,
    changePct: first ? ((last - first) / first) * 100 : 0,
    high, low, first, last, highT, lowT,
    days: Math.max(1, Math.round((points[points.length - 1].t - points[0].t) / 86400000))
  }
}

/**
 * 涨跌色 class：up / down / flat
 */
function trendClass(v) {
  if (v > 0.0001) return 'up'
  if (v < -0.0001) return 'down'
  return 'flat'
}

/**
 * 时间格式化（按粒度）
 * @param {number} ts 毫秒
 * @param {string} granularity minute|hour|day|week|month
 */
function fmtTime(ts, granularity) {
  const d = new Date(ts)
  const p = (n) => (n < 10 ? '0' + n : '' + n)
  const y = d.getFullYear()
  const mo = p(d.getMonth() + 1)
  const day = p(d.getDate())
  const h = p(d.getHours())
  const mi = p(d.getMinutes())
  switch (granularity) {
    case 'minute': return `${mo}-${day} ${h}:${mi}`
    case 'hour':   return `${mo}-${day} ${h}时`
    case 'week':   return `${y}-${mo}-${day}`
    case 'month':  return `${y}年${parseInt(mo, 10)}月`
    default:       return `${y}-${mo}-${day}`
  }
}

/**
 * 根据周期 key 推断时间粒度（用于坐标轴格式化）
 */
function granularityOf(rangeKey) {
  if (rangeKey === '1d') return 'minute'
  if (rangeKey === '1w') return 'hour'
  if (rangeKey === '10y') return 'month'
  if (rangeKey === '3y' || rangeKey === '5y') return 'week'
  return 'day'
}

/**
 * 数字格式化
 */
function fmtNum(v, digits) {
  if (v == null || isNaN(v)) return '--'
  const d = digits == null ? 2 : digits
  return v.toFixed(d)
}

function fmtPct(v) {
  if (v == null || isNaN(v)) return '--'
  return (v >= 0 ? '+' : '') + v.toFixed(2) + '%'
}

module.exports = {
  usdToCnyPerGram, parseYahooSeries, statsOf, trendClass,
  fmtTime, granularityOf, fmtNum, fmtPct
}
