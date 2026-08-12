// cloudfunctions/dailyPush/index.js
// 每日定时推送：定时触发器触发 → 拉最新金价 → 向所有订阅用户发送订阅消息
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

// TODO: 替换为你在公众平台申请的订阅消息模板 ID
// 推荐模板（服务类目可选「金融业-贵金属」）字段：
//   金价(thing) / 涨跌(character_string) / 时间(time) / 备注(thing)
const TEMPLATE_ID = 'YOUR_TEMPLATE_ID_HERE'
const PAGE = 'pages/index/index'

exports.main = async () => {
  if (TEMPLATE_ID.startsWith('YOUR_')) {
    console.warn('[dailyPush] TEMPLATE_ID 未配置，跳过推送')
    return { code: -1, msg: 'template not configured' }
  }

  // 1. 拉最新金价（复用 getGold 云函数）
  let gold = null
  try {
    const res = await cloud.callFunction({ name: 'getGold' })
    gold = res.result && res.result.data
  } catch (e) {
    console.error('[dailyPush] getGold failed', e)
  }
  if (!gold) return { code: -1, msg: 'no gold data' }

  const m = gold.meta
  const trend = m.change >= 0 ? '上涨' : '下跌'
  const changeStr = `${trend} ${Math.abs(m.change).toFixed(2)}元`
  const priceStr = `¥${m.price.toFixed(2)}/克`

  // 2. 查询所有订阅用户（分页拉取）
  const col = db.collection('subscribers')
  const MAX = 100
  let users = []
  let skip = 0
  while (true) {
    const res = await col.skip(skip).limit(MAX).get()
    users = users.concat(res.data)
    if (res.data.length < MAX) break
    skip += MAX
  }

  // 3. 逐用户发送（订阅消息限制：单次发送间隔至少 1 秒）
  let sent = 0, failed = 0
  for (const u of users) {
    try {
      await cloud.openapi.subscribeMessage.send({
        touser: u.openid,
        templateId: TEMPLATE_ID,
        page: PAGE,
        miniprogramState: 'formal',
        data: {
          thing1: { value: priceStr.slice(0, 20) },
          character_string2: { value: changeStr.slice(0, 20) },
          time3: { value: (u.settings && u.settings.time) || '09:00' },
          thing4: { value: '打开小程序查看 9 个周期趋势图' }
        }
      })
      sent++
    } catch (e) {
      failed++
      console.error('[dailyPush] send failed for', u.openid, e)
    }
    await sleep(1100) // 限流保护
  }

  return { code: 0, sent, failed, total: users.length }
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}
