// cloudfunctions/saveSubscriber/index.js
// 保存 / 取消用户的推送订阅（以 openid 为文档 ID）
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { code: -1, msg: 'no openid' }

  const col = db.collection('subscribers')

  try {
    if (event.remove) {
      await col.doc(OPENID).remove()
      return { code: 0 }
    }
    const settings = event.settings || {}
    await col.doc(OPENID).set({
      data: {
        openid: OPENID,
        settings,
        updatedAt: Date.now()
      }
    })
    return { code: 0 }
  } catch (e) {
    console.error('[saveSubscriber]', e)
    return { code: -1, msg: e.message }
  }
}
