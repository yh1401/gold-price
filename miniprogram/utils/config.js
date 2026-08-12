// utils/config.js
// 周期配置：日 / 周 / 月 / 季 / 半年 / 年 / 3年 / 5年 / 10年
// klt: 东财K线周期（5分钟/60分钟/101日/102周/103月）; begDays: 起始回看天数
const RANGES = [
  { key: '1d',  label: '日',   sub: '今日',  klt: 5,   begDays: 3,    maxPoints: 210 },
  { key: '1w',  label: '周',   sub: '5日',   klt: 60,  begDays: 10,   maxPoints: 130 },
  { key: '1m',  label: '月',   sub: '1月',   klt: 101, begDays: 45,   maxPoints: 40 },
  { key: '3m',  label: '季',   sub: '3月',   klt: 101, begDays: 100,  maxPoints: 90 },
  { key: '6m',  label: '半年', sub: '6月',   klt: 101, begDays: 190,  maxPoints: 180 },
  { key: '1y',  label: '年',   sub: '1年',   klt: 101, begDays: 380,  maxPoints: 300 },
  { key: '3y',  label: '3年',  sub: '3年',   klt: 102, begDays: 1100, maxPoints: 160 },
  { key: '5y',  label: '5年',  sub: '5年',   klt: 102, begDays: 1850, maxPoints: 270 },
  { key: '10y', label: '10年', sub: '10年',  klt: 103, begDays: 3700, maxPoints: 130 }
]

// 1 盎司 = 31.1034768 克
const OZ_TO_GRAM = 31.1034768

// 免费数据源（东方财富主源，国内外可达、无需密钥）
const SOURCES = {
  emQuote: 'https://push2.eastmoney.com/api/qt/stock/get?secid=118.AUTD&fields=f43,f44,f45,f46,f57,f58,f59,f60,f86,f169,f170',
  emKline: 'https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=118.AUTD&fqt=1&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58',
  goldApi: 'https://api.gold-api.com/price/XAU', // 美元/盎司备用源（无需密钥）
  sinaFx: 'https://hq.sinajs.cn/list=fx_susdcny'  // 新浪汇率（需 Referer，云函数内使用）
}

module.exports = { RANGES, OZ_TO_GRAM, SOURCES }
