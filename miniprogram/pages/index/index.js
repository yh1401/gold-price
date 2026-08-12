// pages/index/index.js
const echarts = require('../../ec-canvas/echarts')
const { RANGES } = require('../../utils/config')
const { fetchGoldData } = require('../../utils/request')
const { statsOf, trendClass, fmtTime, fmtNum, fmtPct, granularityOf } = require('../../utils/gold')

let chart = null // ECharts 实例
let allData = null // 完整数据 { meta, series }
let activeKey = '1d'

Page({
  data: {
    ranges: RANGES.map(r => ({ key: r.key, label: r.label })),
    activeKey: '1d',
    // 金价卡片
    price: '--', changeText: '--', changePctText: '--', trendClass: 'flat',
    usd: '--', high: '--', low: '--', updateTime: '--', sourceTag: '',
    // 图表
    rangeDesc: '今日走势', rangeChangePct: '',
    ec: { onInit: initChart },
    // 区间统计
    stats: { changePct: '--', high: '--', low: '--', first: '--' },
    isMock: false,
    loading: true
  },

  onLoad() {
    this.load()
  },

  onShow() {
    // 从推送页返回时刷新（间隔 > 10 分钟才刷新）
    if (allData && Date.now() - this._loadedAt > 10 * 60 * 1000) {
      this.load(true)
    }
  },

  onPullDownRefresh() {
    this.load(true).finally(() => wx.stopPullDownRefresh())
  },

  async load(silent) {
    if (!silent) this.setData({ loading: true })
    try {
      const res = await fetchGoldData()
      if (!res || res.code !== 0 || !res.data) throw new Error('bad data')
      allData = res.data
      this._loadedAt = Date.now()
      this.applyMeta()
      this.render()
    } catch (e) {
      console.error('[gold] load failed', e)
      wx.showToast({ title: '加载失败，请重试', icon: 'none' })
    } finally {
      this.setData({ loading: false })
    }
  },

  applyMeta() {
    const m = allData.meta
    const tc = trendClass(m.change)
    const isMock = !!m.isMock
    const hm = new Date(m.updatedAt)
    const p = (n) => (n < 10 ? '0' + n : '' + n)
    this.setData({
      price: fmtNum(m.price, 2),
      changeText: (m.change >= 0 ? '+' : '') + fmtNum(m.change, 2),
      changePctText: fmtPct(m.changePct),
      trendClass: tc,
      usd: fmtNum(m.usd, 1),
      high: fmtNum(m.high, 2),
      low: fmtNum(m.low, 2),
      updateTime: `${p(hm.getHours())}:${p(hm.getMinutes())}`,
      sourceTag: isMock ? '演示数据' : (m.source === 'yahoo' ? '免费行情' : '实时行情'),
      isMock
    })
  },

  // ---- 周期切换 ----
  onRangeTap(e) {
    const key = e.currentTarget.dataset.key
    if (key === activeKey) return
    activeKey = key
    this.setData({ activeKey: key })
    this.render()
  },

  // ---- 图表渲染 ----
  render() {
    if (!chart || !allData) return
    const rg = RANGES.find(r => r.key === activeKey)
    const pts = allData.series[activeKey] || []
    if (!pts.length) return

    const g = granularityOf(activeKey)
    const labels = pts.map(p => fmtTime(p.t, g))
    const values = pts.map(p => p.v)
    const s = statsOf(pts)
    const tc = trendClass(s.change)

    this.setData({
      rangeDesc: rg.sub + '趋势',
      rangeChangePct: fmtPct(s.changePct),
      stats: {
        changePct: fmtPct(s.changePct),
        high: fmtNum(s.high, 2),
        low: fmtNum(s.low, 2),
        first: fmtNum(s.first, 2)
      }
    })

    chart.setOption({
      xAxis: { data: labels },
      series: [{ data: values, markLine: { data: [] } }]
    }, { notMerge: false })

    // 涨跌色调面积渐变
    const gold = '#C9A45C'
    const color = tc === 'up' ? '#D94F4F' : (tc === 'down' ? '#2E9E6B' : gold)
    chart.setOption({
      series: [{
        lineStyle: { color: color },
        itemStyle: { color: color },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: hexToRgba(color, 0.26) },
            { offset: 1, color: hexToRgba(color, 0.02) }
          ])
        }
      }]
    })
  },

  // ---- 交互 ----
  goSubscribe() {
    wx.switchTab({ url: '/pages/subscribe/subscribe' })
  }
})

function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

// ---- ec-canvas 初始化 ----
function initChart(canvas, width, height, dpr) {
  chart = echarts.init(canvas, null, { width, height, devicePixelRatio: dpr })
  canvas.setChart(chart)

  const gridColor = '#F3EEE4'
  const labelColor = '#B8B0A2'
  const tooltipBg = 'rgba(43,38,32,0.92)'

  chart.setOption({
    animation: false,
    grid: { left: 6, right: 10, top: 26, bottom: 4, containLabel: true },
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: tooltipBg,
      borderWidth: 0,
      padding: [8, 12],
      textStyle: { color: '#F6F2EA', fontSize: 11 },
      axisPointer: {
        type: 'cross',
        lineStyle: { color: 'rgba(201,164,92,0.5)', type: 'dashed' },
        crossStyle: { color: 'rgba(201,164,92,0.5)' },
        label: { backgroundColor: '#A8843F', fontSize: 9 }
      },
      formatter(params) {
        if (!params || !params.length) return ''
        const p = params[0]
        return `${p.axisValue}<br/><span style="color:#E5C987;font-weight:600">¥${fmtNum(p.value, 2)}</span> /克`
      }
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: [],
      axisLine: { lineStyle: { color: gridColor } },
      axisTick: { show: false },
      axisLabel: { color: labelColor, fontSize: 10, hideOverlap: true },
      splitLine: { show: false }
    },
    yAxis: {
      type: 'value',
      scale: true,
      axisLabel: { color: labelColor, fontSize: 10, formatter: (v) => v },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: gridColor } }
    },
    series: [{
      name: '金价',
      type: 'line',
      data: [],
      smooth: true,
      showSymbol: false,
      symbol: 'circle',
      lineStyle: { width: 2, color: '#C9A45C' },
      itemStyle: { color: '#C9A45C' },
      areaStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: 'rgba(201,164,92,0.26)' },
          { offset: 1, color: 'rgba(201,164,92,0.02)' }
        ])
      }
    }]
  })

  // 数据可能已就绪（加载慢时），补渲染
  const page = getCurrentPages()[getCurrentPages().length - 1]
  if (page && page.render) page.render()
  return chart
}

module.exports = {
  // 供 ec-canvas 使用（页面级 initChart 通过 data.ec.onInit 注入，无需导出）
}
