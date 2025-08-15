Page({
  data: {
    url: '',
    period: 1,
    times: 1,
    isRunning: false,
    status: '未开始',
    visitedCount: 0,
    timer: null
  },

  inputUrl(e) {
    this.setData({ url: e.detail.value });
  },

  inputPeriod(e) {
    const value = e.detail.value.trim();
    this.setData({ period: value ? parseInt(value) || 1 : '' });
  },

  inputTimes(e) {
    const value = e.detail.value.trim();
    this.setData({ times: value ? parseInt(value) || 1 : '' });
  },

  startVisit() {
    const { url, period, times } = this.data;
    
    if (!url || !url.startsWith('http')) {
      wx.showToast({
        title: '请输入有效的网址',
        icon: 'none'
      });
      return;
    }
    
    if (period < 1) {
      wx.showToast({
        title: '访问周期需大于0',
        icon: 'none'
      });
      return;
    }
    
    if (times < 1) {
      wx.showToast({
        title: '访问次数需大于0',
        icon: 'none'
      });
      return;
    }

    this.setData({
      isRunning: true,
      status: '运行中',
      visitedCount: 0
    });

    this.visitUrl(0);
  },

  visitUrl(count) {
    const { url, period, times } = this.data;
    
    if (count >= times || !this.data.isRunning) {
      this.stopVisit();
      return;
    }

    wx.request({
      url: url,
      success: (res) => {
        this.setData({
          visitedCount: count + 1,
          status: `访问成功 (${count + 1}/${times})`
        });
      },
      fail: (err) => {
    const errorMsg = err.errMsg || '未知错误';
    this.setData({
      visitedCount: count + 1,
      status: `访问失败 (${count + 1}/${times}): ${errorMsg}`
    });
    console.error('Request failed:', err);
  }
    });

    const timer = setTimeout(() => {
      this.visitUrl(count + 1);
    }, period * 1000);

    this.setData({ timer });
  },

  stopVisit() {
    if (this.data.timer) {
      clearTimeout(this.data.timer);
    }
    
    this.setData({
      isRunning: false,
      status: '已停止',
      timer: null
    });
  },

  // 页面隐藏时触发（切换到后台）
  onHide() {
    // 保存当前状态
    this._savedState = {
      isRunning: this.data.isRunning,
      visitedCount: this.data.visitedCount,
      remainingTimes: this.data.times - this.data.visitedCount
    };
    
    // 暂停定时器
    if (this.data.timer) {
      clearTimeout(this.data.timer);
      this.setData({ timer: null });
    }
  },

  // 页面显示时触发（从后台切换回来）
  onShow() {
    // 检查是否有保存的状态
    if (this._savedState && this._savedState.isRunning) {
      // 恢复状态
      this.setData({
        isRunning: true,
        status: '运行中',
        visitedCount: this._savedState.visitedCount
      });
      
      // 继续执行访问任务
      this.visitUrl(this._savedState.visitedCount);
      
      // 清除保存的状态
      this._savedState = null;
    }
  },

  onUnload() {
    if (this.data.timer) {
      clearTimeout(this.data.timer);
    }
  }
});