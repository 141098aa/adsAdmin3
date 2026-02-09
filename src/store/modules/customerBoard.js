// src/store/modules/customerBoard.js
import { getCsSessions, getChatHistory } from '@/api/customerBoard'
import audioPlayer from '@/utils/audio'

const state = {
  pollingTimer: null, // 轮询定时器
  lastSessionSnapshot: {}, // 上次轮询时的会话快照：{ "appUserId1": lastTime1, "appUserId2": lastTime2 }
  activeSessionId: null, // 当前选中的会话ID
  lastMessageTimestamp: null, // 当前会话的最后消息时间戳
  recentSentMessages: {} // 最近发送的消息：{ "appUserId1": timestamp1, "appUserId2": timestamp2 }，用于判断是否是自己发送的消息
}

const mutations = {
  SET_POLLING_TIMER: (state, timer) => {
    state.pollingTimer = timer
  },
  SET_LAST_SESSION_SNAPSHOT: (state, snapshot) => {
    state.lastSessionSnapshot = snapshot
    // 持久化到 localStorage
    localStorage.setItem('csBoard_lastSnapshot', JSON.stringify(snapshot))
  },
  SET_ACTIVE_SESSION_ID: (state, sessionId) => {
    state.activeSessionId = sessionId
    // 切换会话时，清空最后消息时间戳
    if (sessionId === null) {
      state.lastMessageTimestamp = null
    }
  },
  SET_LAST_MESSAGE_TIMESTAMP: (state, timestamp) => {
    state.lastMessageTimestamp = timestamp
  },
  RECORD_SENT_MESSAGE: (state, { appUserId, timestamp }) => {
    // 记录发送的消息，20秒后自动清除（延长记录时间，确保轮询能匹配到）
    state.recentSentMessages[appUserId] = timestamp
    setTimeout(() => {
      if (state.recentSentMessages[appUserId] === timestamp) {
        delete state.recentSentMessages[appUserId]
      }
    }, 20000) // 从10秒延长到20秒，确保轮询能匹配到
  }
}

const actions = {
  // 获取新消息（轮询调用）
  fetchNewMessages({ commit, state, rootState }) {
    // 检查是否有 token，没有 token 则不执行
    if (!rootState.user.token) {
      if (state.pollingTimer) {
        clearInterval(state.pollingTimer)
        commit('SET_POLLING_TIMER', null)
      }
      return Promise.resolve()
    }

    // 并行执行：获取会话列表和聊天记录
    const sessionListPromise = getCsSessions().then(res => {
      if (!res || res.code !== 200) {
        return Promise.resolve()
      }

      const list = res.data || []
      const currentSnapshot = {} // 当前这次轮询的快照
      const lastSnapshot = state.lastSessionSnapshot || {}
      let hasNewMessages = false // 是否有已存在会话的新消息
      let hasNewSession = false // 是否有新会话

      // 遍历当前会话列表，建立快照并对比
      let hasUserNewMessages = false // 是否有未读消息（unreadCount > 0）

      list.forEach(item => {
        const appUserId = item.appUserId
        const currentLastTime = item.lastTime // 后端返回的毫秒时间戳
        const unreadCount = item.unreadCount || 0
        currentSnapshot[appUserId] = currentLastTime

        // 对比：如果这个会话的上次时间戳 < 当前时间戳，说明有新消息
        const lastTime = lastSnapshot[appUserId]
        if (lastTime && currentLastTime > lastTime) {
          hasNewMessages = true

          // 根据 unreadCount 判断是否播放提示音
          // 如果 unreadCount > 0，说明有未读消息，需要播放提示音
          // 如果 unreadCount === 0，说明没有未读消息（可能是客服发送的消息），不播放提示音
          if (unreadCount > 0) {
            hasUserNewMessages = true
          }
        }
      })

      // 检测新会话：比较 currentSnapshot 和 lastSnapshot 的 key 集合
      const currentKeys = new Set(Object.keys(currentSnapshot))
      const lastKeys = new Set(Object.keys(lastSnapshot))
      hasNewSession = [...currentKeys].some(key => !lastKeys.has(key))

      // 如果是第一次轮询（lastSnapshot 为空），不播放提示音
      // 当检测到有未读消息（unreadCount > 0）或新会话时，播放提示音
      const shouldPlaySound = (hasUserNewMessages || hasNewSession) && Object.keys(lastSnapshot).length > 0
      if (shouldPlaySound) {
        // 播放提示音（有未读消息或新会话）
        try {
          audioPlayer.play(require('@/assets/audio/notification.mp3'))
        } catch (e) {
          console.warn('播放提示音失败', e)
        }
      }

      // 更新快照
      commit('SET_LAST_SESSION_SNAPSHOT', currentSnapshot)

      // 触发事件，让页面刷新会话列表
      // 条件：有新会话或新消息，且不是第一次轮询（避免初始化时触发）
      if ((hasNewSession || hasNewMessages) && Object.keys(lastSnapshot).length > 0) {
        window.dispatchEvent(new CustomEvent('csBoard:newMessage'))
      }

      return res
    }).catch(error => {
      console.error('获取客服会话列表失败:', error)

      // 如果是 401 错误，停止轮询
      if (error.response && error.response.status === 401) {
        console.log('认证失败，停止客服看板轮询')
        if (state.pollingTimer) {
          clearInterval(state.pollingTimer)
          commit('SET_POLLING_TIMER', null)
        }
      }
      // 服务器错误也停止轮询
      if (error.response && error.response.status >= 500) {
        console.log('服务器错误，停止客服看板轮询')
        if (state.pollingTimer) {
          clearInterval(state.pollingTimer)
          commit('SET_POLLING_TIMER', null)
        }
      }
    })

    // 如果有选中的会话，同时轮询聊天记录
    const chatHistoryPromise = state.activeSessionId
      ? getChatHistory(state.activeSessionId)
        .then(res => {
          if (!res || res.code !== 200) {
            return Promise.resolve()
          }

          const messages = res.data || []
          if (messages.length > 0) {
            // 获取最后一条消息的时间戳
            const sortedMessages = [...messages].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
            const lastMsg = sortedMessages[sortedMessages.length - 1]
            const currentTimestamp = lastMsg.timestamp

            // 检测是否有新消息（时间戳变化）
            const hasNewMessages = state.lastMessageTimestamp !== null && currentTimestamp > state.lastMessageTimestamp
            
            // 即使没有新消息，也要触发更新事件（用于同步 isDelete 字段的变化）
            // 这样可以确保当消息被删除（isDelete 变为 1）时，页面能及时更新
            if (hasNewMessages || state.lastMessageTimestamp !== null) {
              // 触发事件，通知页面更新聊天记录
              window.dispatchEvent(
                new CustomEvent('csBoard:newChatMessage', {
                  detail: {
                    sessionId: state.activeSessionId,
                    messages: sortedMessages,
                    isFullSync: true // 标记为完全同步，用于更新已存在消息的 isDelete 字段
                  }
                })
              )
            }

            // 更新最后时间戳（即使没有新消息也要更新，用于下次对比）
            commit('SET_LAST_MESSAGE_TIMESTAMP', currentTimestamp)
          } else {
            // 如果没有消息，将时间戳设置为 null（首次加载或清空后）
            // 这样下次有新消息时能正确检测
            if (state.lastMessageTimestamp === null) {
              // 如果已经是 null，不需要重复设置
            } else {
              // 如果之前有消息但现在没有了，重置为 null
              commit('SET_LAST_MESSAGE_TIMESTAMP', null)
            }
          }

          return res
        })
        .catch(error => {
          console.error('获取聊天记录失败:', error)
          // 聊天记录获取失败不影响会话列表的轮询
          return Promise.resolve()
        })
      : Promise.resolve()

    // 等待两个请求都完成
    return Promise.all([sessionListPromise, chatHistoryPromise])
  },

  // 启动轮询
  startCsBoardPolling({ commit, dispatch, state }) {
    // 如果已经有定时器在运行，先停止它
    if (state.pollingTimer) {
      clearInterval(state.pollingTimer)
      commit('SET_POLLING_TIMER', null)
    }

    // 从 localStorage 恢复上次快照（如果有）
    const saved = localStorage.getItem('csBoard_lastSnapshot')
    if (saved) {
      try {
        commit('SET_LAST_SESSION_SNAPSHOT', JSON.parse(saved))
      } catch (e) {
        console.warn('恢复客服看板快照失败', e)
        commit('SET_LAST_SESSION_SNAPSHOT', {})
      }
    }

    // 立即执行一次（建立初始快照，不播放提示音）
    dispatch('fetchNewMessages')

    // 每5秒轮询一次
    const timer = setInterval(() => {
      dispatch('fetchNewMessages')
    }, 5000)

    commit('SET_POLLING_TIMER', timer)
  },

  // 停止轮询
  stopCsBoardPolling({ commit, state }) {
    if (state.pollingTimer) {
      clearInterval(state.pollingTimer)
      commit('SET_POLLING_TIMER', null)
    }
    // 可选：清空快照
    // commit('SET_LAST_SESSION_SNAPSHOT', {})
  }
}

export default {
  namespaced: true,
  state,
  mutations,
  actions
}