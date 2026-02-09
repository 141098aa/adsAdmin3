// src/store/modules/imService.js
import { getSessionsByService, getHistoryByService } from '@/api/imService'
import audioPlayer from '@/utils/audio'

const state = {
  pollingTimer: null, // 轮询定时器
  lastSessionSnapshot: {}, // 上次轮询时的会话快照：{ "appUserId1": lastTime1, "appUserId2": lastTime2 }
  activeSessionId: null, // 当前选中的会话ID
  lastMessageTimestamp: null, // 当前会话的最后消息时间戳
  lastMessageIds: new Set(), // 上次轮询时的消息 ID 集合，用于检测消息删除
  recentSentMessages: {} // 最近发送的消息：{ "appUserId1": timestamp1, "appUserId2": timestamp2 }，用于判断是否是自己发送的消息
}

const mutations = {
  SET_POLLING_TIMER: (state, timer) => {
    state.pollingTimer = timer
  },
  SET_LAST_SESSION_SNAPSHOT: (state, snapshot) => {
    state.lastSessionSnapshot = snapshot
    // 持久化到 localStorage
    localStorage.setItem('imService_lastSnapshot', JSON.stringify(snapshot))
  },
  SET_ACTIVE_SESSION_ID: (state, sessionId) => {
    state.activeSessionId = sessionId
    // 切换会话时，清空最后消息时间戳和消息 ID 集合
    if (sessionId === null) {
      state.lastMessageTimestamp = null
      state.lastMessageIds = new Set()
    }
  },
  SET_LAST_MESSAGE_TIMESTAMP: (state, timestamp) => {
    state.lastMessageTimestamp = timestamp
  },
  SET_LAST_MESSAGE_IDS: (state, messageIds) => {
    state.lastMessageIds = messageIds instanceof Set ? messageIds : new Set(messageIds)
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
    const sessionListPromise = getSessionsByService().then(res => {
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
        const appUserId = item.appUserId || item.openImUserId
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
        window.dispatchEvent(new CustomEvent('imService:newMessage'))
      }

      return res
    }).catch(error => {
      console.error('获取客服会话列表失败:', error)

      // 如果是 401 错误，停止轮询
      if (error.response && error.response.status === 401) {
        console.log('认证失败，停止在线客服轮询')
        if (state.pollingTimer) {
          clearInterval(state.pollingTimer)
          commit('SET_POLLING_TIMER', null)
        }
      }
      // 服务器错误也停止轮询
      if (error.response && error.response.status >= 500) {
        console.log('服务器错误，停止在线客服轮询')
        if (state.pollingTimer) {
          clearInterval(state.pollingTimer)
          commit('SET_POLLING_TIMER', null)
        }
      }
    })

    // 如果有选中的会话，同时轮询聊天记录
    const chatHistoryPromise = state.activeSessionId
      ? getHistoryByService(state.activeSessionId)
        .then(res => {
          if (!res || res.code !== 200) {
            return Promise.resolve()
          }

          const messages = res.data || []
          // 过滤掉 isDelete === 1 的消息
          const filteredMessages = messages.filter(m => m.isDelete !== 1)

          if (filteredMessages.length > 0) {
            // 获取最后一条消息的时间戳
            const sortedMessages = [...filteredMessages].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
            const lastMsg = sortedMessages[sortedMessages.length - 1]
            const currentTimestamp = lastMsg.timestamp

            // 获取当前消息的 ID 集合
            const currentMessageIds = new Set(sortedMessages.map(m => m.id))

            // 检测是否有变化（新增消息或删除消息）
            const hasNewMessages = state.lastMessageTimestamp !== null && currentTimestamp > state.lastMessageTimestamp
            const hasDeletedMessages = state.lastMessageIds.size > 0 && 
              [...state.lastMessageIds].some(id => !currentMessageIds.has(id))
            const hasNewMessageIds = currentMessageIds.size > 0 && 
              [...currentMessageIds].some(id => !state.lastMessageIds.has(id))

            // 如果有新消息、删除消息或消息 ID 集合有变化，触发同步事件
            if (hasNewMessages || hasDeletedMessages || hasNewMessageIds || state.lastMessageIds.size === 0) {
              // 触发事件，通知页面更新聊天记录（完全同步服务器返回的消息列表）
              window.dispatchEvent(
                new CustomEvent('imService:newChatMessage', {
                  detail: {
                    sessionId: state.activeSessionId,
                    messages: sortedMessages,
                    isFullSync: hasDeletedMessages || state.lastMessageIds.size === 0 // 标记是否为完全同步
                  }
                })
              )
            }

            // 更新最后时间戳和消息 ID 集合
            commit('SET_LAST_MESSAGE_TIMESTAMP', currentTimestamp)
            commit('SET_LAST_MESSAGE_IDS', currentMessageIds)
          } else {
            // 如果没有消息，将时间戳设置为 null，清空消息 ID 集合
            if (state.lastMessageTimestamp !== null) {
              commit('SET_LAST_MESSAGE_TIMESTAMP', null)
            }
            commit('SET_LAST_MESSAGE_IDS', new Set())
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
  startImServicePolling({ commit, dispatch, state }) {
    // 如果已经有定时器在运行，先停止它
    if (state.pollingTimer) {
      clearInterval(state.pollingTimer)
      commit('SET_POLLING_TIMER', null)
    }

    // 从 localStorage 恢复上次快照（如果有）
    const saved = localStorage.getItem('imService_lastSnapshot')
    if (saved) {
      try {
        commit('SET_LAST_SESSION_SNAPSHOT', JSON.parse(saved))
      } catch (e) {
        console.warn('恢复在线客服快照失败', e)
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
  stopImServicePolling({ commit, state }) {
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



