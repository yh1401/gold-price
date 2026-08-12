// utils/mock.js
// 演示数据兜底：无网络 / API 不可用时保证界面可用
// 确定性种子随机，多次打开数据一致；基准价贴近真实行情（2026年约 4400 美元/盎司）
const { OZ_TO_GRAM } = require('./config')
const { statsOf } = require('./gold')

// 种子随机
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6D2B79F5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 10 年日线随机游走（美元/盎司，2016 约 1300 → 2026 约 4400）
function genDailyUsd() {
  const rand = mulberry32(20260812)
  const points = []
  let price = 1300
  const start = Date.UTC(2016, 7, 12)
  const days = 3660
  for (let i = 0; i < days; i++) {
    const drift = 0.00047
    const vol = 0.014
    price *= 1 + drift + (rand() - 0.5) * 2 * vol
    if (rand() < 0.002) price *= 0.97 // 偶发回调
    points.push({ t: start + i * 86400000, v: +price.toFixed(2) })
  }
  return points
}

// 今日 5 分钟日内线
function genIntradayUsd(daily) {
  const last = daily[daily.length - 1]
  const rand = mulberry32(20260813)
  const pts = []
  let p = last.v * 0.998
  const startT = last.t - 4 * 3600 * 1000
  for (let i = 0; i < 48; i++) {
    p *= 1 + (rand() - 0.5) * 0.004
    pts.push({ t: startT + i * 300000, v: +p.toFixed(2) })
  }
  return pts
}

// 周图：最近 5 个交易日，每天 6 个 60 分钟点（共 30 点，避免稀疏）
function genWeekCny(dailyCny) {
  const last5 = dailyCny.slice(-5)
  const rand = mulberry32(20260814)
  const pts = []
  for (let i = 0; i < last5.length - 1; i++) {
    const a = last5[i], b = last5[i + 1]
    for (let j = 0; j < 6; j++) {
      const f = j / 6
      const v = a.v + (b.v - a.v) * f + (rand() - 0.5) * 0.004 * a.v
      pts.push({ t: a.t + (b.t - a.t) * f, v: +v.toFixed(2) })
    }
  }
  pts.push(last5[last5.length - 1])
  return pts
}

/**
 * 生成完整演示数据（结构同真实接口）
 */
function buildMock() {
  const fx = 7.1
  const dailyUsd = genDailyUsd()
  const intradayUsd = genIntradayUsd(dailyUsd)
  const cny = (usd) => +(usd * fx / OZ_TO_GRAM).toFixed(2)
  const conv = (pts) => pts.map(p => ({ t: p.t, v: cny(p.v) }))

  const dailyCny = conv(dailyUsd)
  const n = dailyCny.length
  const take = (k) => conv(dailyUsd.slice(n - k))

  const todayCny = conv(intradayUsd)
  const s = statsOf(todayCny)
  const usdLast = intradayUsd[intradayUsd.length - 1].v
  const usdFirst = intradayUsd[0].v

  const series = {
    '1d': todayCny,
    '1w': genWeekCny(dailyCny),
    '1m': take(22),
    '3m': take(66),
    '6m': take(130),
    '1y': take(250),
    '3y': take(750),
    '5y': take(1250),
    '10y': dailyCny
  }

  return {
    code: 0,
    data: {
      meta: {
        price: cny(usdLast),
        change: +(cny(usdLast) - cny(usdFirst)).toFixed(2),
        changePct: +(((usdLast - usdFirst) / usdFirst) * 100).toFixed(2),
        usd: usdLast,
        usdChangePct: +(((usdLast - usdFirst) / usdFirst) * 100).toFixed(2),
        high: s.high, low: s.low,
        fx: fx,
        updatedAt: Date.now(),
        source: 'mock',
        isMock: true
      },
      series: series
    }
  }
}

module.exports = { buildMock }
