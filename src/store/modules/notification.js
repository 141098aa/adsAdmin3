import { getNewTips } from '@/api/notification'
import audioPlayer from '@/utils/audio'

const state = {
  notifications: [], // 通知列表
  lastTimestamp: null, // 最后时间戳
  pollingTimer: null // 轮询定时器
}

const mutations = {
  SET_NOTIFICATIONS: (state, notifications) => {
    state.notifications = notifications
  },
  ADD_NOTIFICATION: (state, notification) => {
    // 先检查是否已存在相同 ID 的通知（防止重复添加）
    const existingById = state.notifications.findIndex(
      item => item.id === notification.id
    )
    if (existingById > -1) {
      console.warn('通知已存在，跳过添加:', notification.id)
      return
    }
    // 查找是否已存在相同 link 的通知
    const existingIndex = state.notifications.findIndex(
      item => item.link === notification.link && item.link !== ''
    )

    if (existingIndex > -1) {
      // 如果存在，累加接口返回的数量
      const existing = state.notifications[existingIndex]
      existing.tipContentNum = (existing.tipContentNum || 1) + (notification.tipContentNum || 1)

      // 更新内容，显示数量
      // 如果内容中包含数量标签，更新它
      const contentMatch = existing.content.match(/<span[^>]*>(\d+)<\/span>/)
      if (contentMatch) {
        existing.content = existing.content.replace(
          /<span[^>]*>\d+<\/span>/,
          `<span class="label label-danger">${existing.tipContentNum}</span>`
        )
      } else {
        // 如果没有数量标签，添加或更新
        existing.content = existing.content.replace(
          /(\d+)/,
          existing.tipContentNum.toString()
        ) || existing.content + ` <span class="label label-danger">${existing.tipContentNum}</span>`
      }

      // 更新时间戳为最新
      existing.timestamp = notification.timestamp

      // 将通知移到最前面（新消息在上方）
      state.notifications.splice(existingIndex, 1)
      state.notifications.unshift(existing)
    } else {
      // 不存在，添加新通知
      state.notifications.unshift(notification)
    }
  },
  REMOVE_NOTIFICATION: (state, id) => {
    const index = state.notifications.findIndex(item => item.id === id)
    if (index > -1) {
      state.notifications.splice(index, 1)
    }
  },
  SET_LAST_TIMESTAMP: (state, timestamp) => {
    state.lastTimestamp = timestamp
    // 保存到 localStorage
    localStorage.setItem('notification_lastTimestamp', timestamp)
  },
  SET_POLLING_TIMER: (state, timer) => {
    state.pollingTimer = timer
  }
}

const actions = {
  // 获取新消息
  fetchNewTips({ commit, state, rootState }) {
    // 检查是否有 token，没有 token 则不执行
    if (!rootState.user.token) {
      // 如果定时器还在运行，停止它
      if (state.pollingTimer) {
        clearInterval(state.pollingTimer)
        commit('SET_POLLING_TIMER', null)
      }
      return Promise.resolve()
    }

    // 确保 lastTimestamp 是数字类型
    let lastTimestamp = state.lastTimestamp
    if (!lastTimestamp) {
      const saved = localStorage.getItem('notification_lastTimestamp')
      lastTimestamp = saved ? parseInt(saved, 10) : Date.now()
    }
    // 确保是数字
    lastTimestamp = Number(lastTimestamp) || Date.now()

    // 在发送请求前，先保存当前时间戳（用于下次请求）
    const requestTimestamp = Date.now()

    return getNewTips(lastTimestamp).then(response => {

      if (response.code === 200 && response.data && response.data.length > 0) {
        console.log(response.data.length);

        // 处理新消息
        response.data.forEach((msg, index) => {
          const notification = {
            // 使用更精确的时间戳和随机数确保唯一性
            id: `tip_${requestTimestamp}_${index}_${Math.random().toString(36).substr(2, 9)}`,
            content: msg.tip_message || '',
            link: msg.tip_url || '',
            type: 'info',
            timestamp: requestTimestamp, // 使用请求时的时间戳，而不是创建通知时的时间戳
            tipContentNum: msg.tip_content_num || 1
          }
          commit('ADD_NOTIFICATION', notification)
        })

        // 播放铃声
        audioPlayer.play(require('@/assets/audio/notification.mp3'))

        // 使用请求时的时间戳，而不是处理完的时间戳
        commit('SET_LAST_TIMESTAMP', requestTimestamp)
      } else {
        commit('SET_LAST_TIMESTAMP', requestTimestamp)
      }
    }).catch(error => {
      console.error('获取新消息失败:', error)

      // 如果是 401 错误，停止轮询
      if (error.response && error.response.status === 401) {
        console.log('认证失败，停止轮询')
        if (state.pollingTimer) {
          clearInterval(state.pollingTimer)
          commit('SET_POLLING_TIMER', null)
        }
      }
      if (error.response && error.response.status >= 500) {
        console.log('服务器错误，停止轮询');
        if (state.pollingTimer) {
          clearInterval(state.pollingTimer);
          commit('SET_POLLING_TIMER', null);
        }
      }

      commit('SET_LAST_TIMESTAMP', requestTimestamp)
    })
  },

  // 移除通知
  removeNotification({ commit }, id) {
    commit('REMOVE_NOTIFICATION', id)
  },

  // 启动轮询
  startPolling({ commit, dispatch, state }) {
    // 如果已经有定时器在运行，先停止它
    if (state.pollingTimer) {
      clearInterval(state.pollingTimer)
      commit('SET_POLLING_TIMER', null)
    }

    // 初始化时间戳
    const savedTimestamp = localStorage.getItem('notification_lastTimestamp')
    if (savedTimestamp) {
      commit('SET_LAST_TIMESTAMP', parseInt(savedTimestamp))
    } else {
      commit('SET_LAST_TIMESTAMP', Date.now())
    }

    // 立即执行一次
    dispatch('fetchNewTips')

    // 每5秒轮询一次
    const timer = setInterval(() => {
      dispatch('fetchNewTips')
      //console.log(getTime);
    }, 5000)

    commit('SET_POLLING_TIMER', timer)
  },

  // 停止轮询
  stopPolling({ commit, state }) {
    if (state.pollingTimer) {
      clearInterval(state.pollingTimer)
      commit('SET_POLLING_TIMER', null)
    }
  },
}

export default {
  namespaced: true,
  state,
  mutations,
  actions
}