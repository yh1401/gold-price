// pages/subscribe/subscribe.js
const DEFAULT_SETTINGS = {
  enabled: true,
  time: '09:00',
  items: ['price', 'trend']
}

// TODO: 在微信公众平台「功能-订阅消息」申请模板后，替换为你的模板 ID
// 推荐模板字段：金价(thing) / 涨跌(character_string) / 时间(time) / 备注(thing)
const TEMPLATE_ID = 'YOUR_TEMPLATE_ID_HERE'

Page({
  data: {
    settings: { ...DEFAULT_SETTINGS },
    timeRange: ['07:00', '08:00', '09:00', '10:00', '12:00', '18:00', '20:00', '21:00'],
    timeIndex: 2,
    items: [
      { key: 'price', label: '当前金价 + 涨跌', checked: true },
      { key: 'trend', label: '近30日趋势小结', checked: true }
    ],
    subscribed: false,
    cloudReady: false
  },

  onLoad() {
    const app = getApp()
    const cached = wx.getStorageSync('gold_sub_settings')
    if (cached) this.applySettings(cached)
    this.setData({
      cloudReady: !!(app.globalData && app.globalData.cloudReady),
      subscribed: !!wx.getStorageSync('gold_sub_subscribed')
    })
  },

  applySettings(s) {
    const timeIndex = Math.max(0, this.data.timeRange.indexOf(s.time))
    this.setData({
      settings: { ...DEFAULT_SETTINGS, ...s },
      timeIndex,
      items: this.data.items.map(it => ({
        ...it,
        checked: (s.items || []).includes(it.key)
      }))
    })
  },

  onToggle(e) {
    this.setData({ 'settings.enabled': e.detail.value })
    this.saveLocal()
  },

  onTimeChange(e) {
    const idx = Number(e.detail.value)
    this.setData({
      timeIndex: idx,
      'settings.time': this.data.timeRange[idx]
    })
    this.saveLocal()
  },

  onItemTap(e) {
    const key = e.currentTarget.dataset.key
    const items = this.data.items.map(it =>
      it.key === key ? { ...it, checked: !it.checked } : it
    )
    // 至少保留一项
    if (!items.some(i => i.checked)) return
    this.setData({ items })
    this.saveLocal()
  },

  saveLocal() {
    const settings = {
      enabled: this.data.settings.enabled,
      time: this.data.settings.time,
      items: this.data.items.filter(i => i.checked).map(i => i.key)
    }
    this.setData({ settings })
    wx.setStorageSync('gold_sub_settings', settings)
    if (this.data.cloudReady) {
      wx.cloud.callFunction({
        name: 'saveSubscriber',
        data: { settings }
      }).catch(err => console.warn('[sub] save to cloud failed', err))
    }
  },

  // 授权订阅消息（一次性，需用户点击触发）
  onAuthorize() {
    if (TEMPLATE_ID.startsWith('YOUR_')) {
      wx.showModal({
        title: '需要配置模板',
        content: '请先在公众平台「订阅消息」申请模板，将模板 ID 填入 pages/subscribe/subscribe.js 中，即可开启推送。',
        showCancel: false
      })
      return
    }
    wx.requestSubscribeMessage({
      tmplIds: [TEMPLATE_ID],
      success: (res) => {
        if (res[TEMPLATE_ID] === 'accept') {
          wx.setStorageSync('gold_sub_subscribed', true)
          this.setData({ subscribed: true })
          this.saveLocal()
          wx.showToast({ title: '订阅成功', icon: 'success' })
        } else {
          wx.showToast({ title: '未授权订阅', icon: 'none' })
        }
      },
      fail: () => {
        wx.showToast({ title: '授权失败，请重试', icon: 'none' })
      }
    })
  },

  onUnsubscribe() {
    wx.showModal({
      title: '取消推送',
      content: '确定不再接收每日金价推送吗？',
      success: (res) => {
        if (!res.confirm) return
        wx.removeStorageSync('gold_sub_subscribed')
        wx.removeStorageSync('gold_sub_settings')
        this.setData({ subscribed: false })
        if (this.data.cloudReady) {
          wx.cloud.callFunction({ name: 'saveSubscriber', data: { remove: true } }).catch(() => {})
        }
        wx.showToast({ title: '已取消', icon: 'none' })
      }
    })
  },

  onPreview() {
    wx.switchTab({ url: '/pages/index/index' })
  }
})
