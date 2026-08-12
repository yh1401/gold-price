// app.js
App({
  globalData: {
    // 云开发是否可用（没有云环境时自动降级为直连免费 API）
    cloudReady: false,
    envId: 'YOUR_CLOUD_ENV_ID' // TODO: 开通云开发后替换为你的环境 ID
  },

  onLaunch() {
    // 尝试初始化云开发（失败不影响使用，会降级为直连模式）
    if (wx.cloud) {
      try {
        wx.cloud.init({
          env: this.globalData.envId,
          traceUser: true
        })
        this.globalData.cloudReady = true
      } catch (e) {
        this.globalData.cloudReady = false
      }
    }
  }
})
