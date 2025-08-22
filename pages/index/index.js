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
      status: '任务已提交',
      visitedCount: 0
    });

    // 硬编码fnos域名，只发送一次请求到服务端，由服务端负责按参数访问网址
    const fnosUrl = 'https://fnos.xioayaokeyx.top:11111';
    wx.request({
      url: fnosUrl,
      data: {
        url: url,
        period: period,
        times: times
      },
      success: (res) => {
        console.log('服务端响应:', res.data);
        if (res.data && res.data.success) {
          this.setData({
            status: '任务已启动',
            taskId: res.data.task_id || '未知任务ID'
          });
          wx.showToast({
            title: '任务已提交成功',
            icon: 'success'
          });
          
          // 开始定期查询任务状态
          this.startPollingTaskStatus();
        } else {
          this.setData({
            status: '任务提交失败',
            isRunning: false
          });
          wx.showToast({
            title: res.data?.error || '服务端处理失败',
            icon: 'none'
          });
        }
      },
      fail: (err) => {
        const errorMsg = err.errMsg || '未知错误';
        this.setData({
          status: '请求失败: ' + errorMsg,
          isRunning: false
        });
        console.error('Request failed:', err);
        wx.showToast({
          title: '请求服务端失败',
          icon: 'none'
        });
      }
    });
  },
  
  // 定期查询任务状态
  startPollingTaskStatus() {
    const pollInterval = 2000; // 每2秒查询一次
    
    const pollTaskStatus = () => {
      if (!this.data.isRunning || !this.data.taskId) {
        return;
      }
      
      const fnosUrl = 'https://fnos.xioayaokeyx.top:11111';
      wx.request({
        url: `${fnosUrl}/status`,
        data: {
          task_id: this.data.taskId
        },
        success: (res) => {
          console.log('任务状态查询结果:', res.data);
          if (res.data && res.data.success) {
            // 更新访问次数
            this.setData({
              visitedCount: res.data.completed_times || 0,
              status: `任务进行中: ${res.data.completed_times}/${res.data.total_times}`
            });
            
            // 如果任务已完成，停止轮询
            if (res.data.status === 'completed') {
              this.setData({
                isRunning: false,
                status: `任务已完成: 成功${res.data.success_count}次, 失败${res.data.fail_count}次`
              });
              return;
            }
          }
          
          // 继续轮询
          if (this.data.isRunning) {
            this.data.timer = setTimeout(pollTaskStatus, pollInterval);
          }
        },
        fail: (err) => {
          console.error('任务状态查询失败:', err);
          // 即使查询失败，也继续尝试轮询
          if (this.data.isRunning) {
            this.data.timer = setTimeout(pollTaskStatus, pollInterval);
          }
        }
      });
    };
    
    // 立即开始第一次查询
    pollTaskStatus();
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
    // 由于任务在服务端执行，不需要保存定时器状态
    if (this.data.isRunning) {
      this.setData({
        status: '任务在服务端运行中'
      });
    }
  },

  // 页面显示时触发（从后台切换回来）
  onShow() {
    // 可以添加查询任务状态的逻辑（如果服务端提供了相应API）
  },

  onUnload() {
    // 由于任务在服务端执行，不需要清除定时器
  }
});