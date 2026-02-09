<template>
  <div class="cs-board-container">
    <!-- 左侧：会话列表 -->
    <div class="cs-sidebar">
      <div class="cs-search">
        <el-input v-model="keyword" size="small" placeholder="搜索用户昵称 / ID" clearable />
      </div>

      <el-scrollbar class="cs-session-list">
        <div v-for="session in filteredSessions" :key="session.sessionId"
          :class="['cs-session-item', { active: session.sessionId === activeSessionId }]"
          @click="handleSelectSession(session)">
          <!-- 未读角标放在最外层，方便绝对定位 -->
          <el-badge v-if="session.unreadCount > 0" :value="session.unreadCount" class="cs-unread-badge" />

          <div class="cs-session-title">
            <div class="cs-user-info">
              <el-avatar :size="32"
                :src="session.userAvatar && !avatarErrorMap[session.sessionId] ? session.userAvatar : null"
                :class="['cs-avatar', { 'cs-avatar-no-img': !session.userAvatar || avatarErrorMap[session.sessionId] }]"
                @error="handleAvatarError(session.sessionId)">
                {{ session.userName && session.userName[0] }}
              </el-avatar>
              <div class="cs-user-text">
                <span class="cs-user-name">{{ session.userName }}</span>
                <span class="cs-last-msg" :title="session.lastMsgDisplay">
                  {{ session.lastMsgDisplay || '暂无消息' }}
                </span>
              </div>
            </div>
            <span class="cs-time">{{ session.lastTime }}</span>
          </div>
        </div>

        <div v-if="!loading && filteredSessions.length === 0" class="cs-empty">
          暂无会话数据
        </div>
      </el-scrollbar>
    </div>

    <!-- 右侧：聊天内容 -->
    <div class="cs-chat-panel" v-if="activeSession">
      <div class="cs-chat-header">
        <div class="cs-chat-user">
          <el-avatar :size="40"
            :src="activeSession.userAvatar && !avatarErrorMap[activeSession.sessionId] ? activeSession.userAvatar : null"
            :class="['cs-avatar-large', { 'cs-avatar-no-img': !activeSession.userAvatar || avatarErrorMap[activeSession.sessionId] }]"
            @error="handleAvatarError(activeSession.sessionId)">
            {{ activeSession.userName && activeSession.userName[0] }}
          </el-avatar>
          <div class="cs-chat-user-info">
            <div class="cs-chat-name">{{ activeSession.userName }}</div>
            <div class="cs-chat-sub">用户ID：{{ activeSession.userId || activeSession.appUserId }}</div>
          </div>
        </div>
        <div class="cs-chat-time">最后消息时间：{{ activeSession.lastTime || '-' }}</div>
      </div>

      <div class="cs-chat-body">
        <div v-if="historyLoading" class="cs-history-loading">聊天记录加载中...</div>

        <el-scrollbar v-else class="cs-history-scroll" ref="historyScroll">
          <div v-if="messages.length === 0" class="cs-empty">
            暂无聊天记录
          </div>

          <div v-for="msg in messages" :key="msg.id" :class="['cs-msg-row', msg.from === 'cs' ? 'right' : 'left']">
            <div class="cs-msg-bubble" :class="{ 'cs-msg-bubble-image': msg.contentType === 102 }"
              @contextmenu.prevent="handleRightClick($event, msg)" @mouseleave="handleMsgBubbleLeave(msg)">
              <!-- 文本 -->
              <div v-if="msg.contentType === 101" class="cs-msg-text">
                {{ msg.message }}
              </div>
              <!-- 图片 -->
              <div v-else-if="msg.contentType === 102" class="cs-msg-image-wrap">
                <el-image :src="msg.message" :preview-src-list="[msg.message]" fit="contain" class="cs-msg-image" />
              </div>
              <!-- 其它类型兜底 -->
              <div v-else class="cs-msg-text">
                [不支持的消息类型：{{ msg.contentType }}]
              </div>

              <div class="cs-msg-time">{{ msg.time }}</div>
            </div>
          </div>
        </el-scrollbar>
      </div>

      <!-- 发送消息输入栏 -->
      <div class="cs-input-bar">
        <!-- 上传图片按钮：走和项目其它地方一样的 /system/oss/upload 接口 -->
        <el-upload class="cs-upload" :show-file-list="false" :action="baseUrl + '/system/oss/upload'"
          :headers="uploadHeaders" :on-success="handleUploadSuccess">
          <el-button icon="el-icon-picture-outline" />
        </el-upload>

        <el-input v-model="draft" type="textarea" :rows="2" placeholder="输入消息，回车发送（Shift+Enter 换行）"
          @keydown.native="handleKeydown" @paste.native="handlePaste" />
        <el-button type="primary" :loading="sending" @click="handleSendText">
          发送
        </el-button>
      </div>
    </div>

    <div class="cs-chat-panel cs-chat-empty" v-else>
      <span v-if="loading">正在加载会话列表...</span>
      <span v-else>请选择左侧的会话</span>
    </div>
    <!-- 右键菜单 -->
    <div v-show="contextMenuVisible"
      :style="{ position: 'fixed', left: contextMenuX + 'px', top: contextMenuY + 'px', zIndex: 9999 }"
      class="context-menu" @click.stop @mouseenter="handleMenuEnter" @mouseleave="handleMenuLeave">
      <el-button-group>
        <el-button size="mini" @click.stop="handleContextMenuSelect('revoke')">撤回</el-button>
        <el-button size="mini" @click.stop="handleContextMenuSelect('delete')">删除</el-button>
      </el-button-group>
    </div>
  </div>
</template>

<script>
import { getSessionsByService, getHistoryByService, sendByService, revokeMessage } from '@/api/imService'
import { getToken } from '@/utils/auth'
import request from '@/utils/request'

export default {
  name: 'IM',
  data() {
    return {
      loading: false,
      historyLoading: false,
      sessions: [],
      activeSessionId: null,
      keyword: '',
      messages: [],
      draft: '',
      sending: false,
      avatarErrorMap: {},  // 记录加载失败的头像
      avatarErrorUrls: JSON.parse(localStorage.getItem('im_avatar_error_urls') || '{}'), // 持久化存储失败的头像 URL
      clearedUnreadSessions: {}, // 记录已清除未读标记的会话：{ "sessionId": clearedUnreadCount }
      contextMenuVisible: false,  // 右键菜单是否显示
      contextMenuX: 0,            // 右键菜单 X 坐标
      contextMenuY: 0,            // 右键菜单 Y 坐标
      currentRightClickMsg: null,  // 当前右键点击的消息
      menuHovered: false,  // 菜单是否被鼠标悬停
      msgBubbleHovered: false,  // 消息气泡是否被鼠标悬停

      // 上传图片用的基础地址和请求头
      baseUrl: process.env.VUE_APP_BASE_API,
      uploadHeaders: {
        Authorization: 'Bearer ' + getToken()
      }
    }
  },
  computed: {
    activeSession() {
      return this.sessions.find(s => s.sessionId === this.activeSessionId) || null
    },
    filteredSessions() {
      const kw = this.keyword.trim().toLowerCase()
      if (!kw) return this.sessions
      return this.sessions.filter(
        s =>
          (s.userName || '').toLowerCase().includes(kw) ||
          String(s.appUserId || '').toLowerCase().includes(kw) ||
          String(s.userId || '').toLowerCase().includes(kw)   // 新增这一行
      )
    }
  },
  created() {
    this.loadSessionList()
    // 启动轮询（只在第一次进入页面时启动，避免重复）
    if (!this.$store.state.imService.pollingTimer) {
      this.$store.dispatch('imService/startImServicePolling')
    }
  },
  mounted() {
    // 监听轮询触发的"有新消息"事件
    window.addEventListener('imService:newMessage', this.loadSessionList)
    // 监听聊天记录的新消息事件
    window.addEventListener('imService:newChatMessage', this.handleNewChatMessage)
    // 监听页面滚动，隐藏右键菜单
    window.addEventListener('scroll', this.hideContextMenu, true)
    // 监听窗口大小改变（包括缩放），隐藏右键菜单
    window.addEventListener('resize', this.hideContextMenu)
    // 监听聊天区域的滚动
    this.$nextTick(() => {
      const scrollbar = this.$refs.historyScroll
      if (scrollbar && scrollbar.wrap) {
        scrollbar.wrap.addEventListener('scroll', this.hideContextMenu)
      }
    })
  },
  beforeDestroy() {
    // 组件销毁时移除监听（防止重复绑定）
    window.removeEventListener('imService:newMessage', this.loadSessionList)
    window.removeEventListener('imService:newChatMessage', this.handleNewChatMessage)

    // 移除滚动事件监听
    window.removeEventListener('scroll', this.hideContextMenu, true)
    // 移除窗口大小改变监听
    window.removeEventListener('resize', this.hideContextMenu)

    // 清理聊天区域的滚动监听
    const scrollbar = this.$refs.historyScroll
    if (scrollbar && scrollbar.wrap) {
      scrollbar.wrap.removeEventListener('scroll', this.hideContextMenu)
    }

    // 清理右键菜单事件监听
    document.removeEventListener('click', this.hideContextMenu)

    // 组件销毁时，清空 store 中的选中会话ID
    this.$store.commit('imService/SET_ACTIVE_SESSION_ID', null)
  },
  methods: {
    async loadSessionList() {
      this.loading = true
      try {
        const res = await getSessionsByService()
        if (!res || res.code !== 200) {
          this.$message.error(res && res.msg ? res.msg : '获取会话列表失败')
          return
        }
        const list = res.data || []

        this.sessions = list.map(item => {
          const sessionId = item.appUserId || item.openImUserId
          let unreadCount = item.unreadCount || 0

          // 如果这个会话已经被手动清除过未读标记
          if (this.clearedUnreadSessions[sessionId] !== undefined) {
            const clearedCount = this.clearedUnreadSessions[sessionId]
            // 如果服务器返回的未读数量 <= 清除时的数量，说明没有新消息，保持为0
            // 如果服务器返回的未读数量 > 清除时的数量，说明有新消息，应该显示新的未读数量
            if (unreadCount <= clearedCount) {
              unreadCount = 0
            } else {
              // 有新消息，移除清除标记，显示新的未读数量
              delete this.clearedUnreadSessions[sessionId]
            }
          }

          return {
            sessionId: sessionId,
            appUserId: item.appUserId || item.openImUserId,
            userName: item.userName,
            userAvatar: item.userAvatar,
            lastMsg: item.lastMessage,
            lastMsgDisplay: this.formatLastMsg(item.lastMessage),
            lastTime: this.formatTime(item.lastTime),
            unreadCount: unreadCount,
            openImUserId: item.openImUserId || item.appUserId,
            customerUserId: item.customerUserId,  // 确保保存客服ID，用于发送消息
            userId: item.userId
          }
        })
        // 清理不再使用的失败记录（在检查之前先清理）
        this.cleanupOldErrorUrls()
        // 先检查 localStorage 中是否有失败记录
        this.sessions.forEach(session => {
          if (session.userAvatar) {
            // 如果 localStorage 中标记为失败，直接标记到 avatarErrorMap
            if (this.avatarErrorUrls[session.userAvatar]) {
              this.$set(this.avatarErrorMap, session.sessionId, true)
            }
          } else {
            // 没有头像，直接标记为失败
            this.$set(this.avatarErrorMap, session.sessionId, true)
          }
        })

        // 主动检测每个头像是否能加载（5秒超时）
        this.sessions.forEach(session => {
          if (session.userAvatar && !this.avatarErrorUrls[session.userAvatar]) {
            // 只有 localStorage 中没有失败记录的才尝试加载
            const img = new Image()
            let timeoutId = null
            let isHandled = false

            const handleSuccess = () => {
              if (isHandled) return
              isHandled = true
              if (timeoutId) clearTimeout(timeoutId)
              // 图片加载成功，从 localStorage 中移除失败记录（如果存在）
              if (this.avatarErrorUrls[session.userAvatar]) {
                delete this.avatarErrorUrls[session.userAvatar]
                this.saveAvatarErrorUrls()
              }
              // 确保不在错误列表中
              if (this.avatarErrorMap[session.sessionId]) {
                this.$set(this.avatarErrorMap, session.sessionId, false)
              }
            }

            const handleError = () => {
              if (isHandled) return
              isHandled = true
              if (timeoutId) clearTimeout(timeoutId)
              // 图片加载失败，保存到 localStorage
              this.avatarErrorUrls[session.userAvatar] = true
              this.saveAvatarErrorUrls()
              // 标记到 avatarErrorMap
              this.$set(this.avatarErrorMap, session.sessionId, true)
            }

            // 设置5秒超时
            timeoutId = setTimeout(() => {
              handleError() // 超时视为加载失败
            }, 5000)

            img.onload = handleSuccess
            img.onerror = handleError

            img.src = session.userAvatar
          }
        })

        // 只在首次加载（没有选中任何会话）时自动选中第一个
        // 注意：轮询更新时，如果已经有选中的会话，不要重新选中第一个，避免页面抖动
        if (this.sessions.length > 0 && !this.activeSessionId) {
          const first = this.sessions[0]
          this.activeSessionId = first.sessionId
          // 同步更新 store 中的选中会话ID（重要！）
          this.$store.commit('imService/SET_ACTIVE_SESSION_ID', first.openImUserId || first.appUserId)
          this.loadHistory(first.openImUserId || first.appUserId)
        } else if (this.activeSessionId) {
          // 如果已经有选中的会话，确保它仍然存在于新的会话列表中
          // 如果不存在，说明会话已被删除，清空选中状态
          const stillExists = this.sessions.some(s => s.sessionId === this.activeSessionId)
          if (!stillExists) {
            this.activeSessionId = null
            this.$store.commit('imService/SET_ACTIVE_SESSION_ID', null)
          }
        }
      } catch (e) {
        this.$message.error(e.message || '请求会话列表异常')
      } finally {
        this.loading = false
      }
    },
    // 保存失败的头像 URL 到 localStorage
    saveAvatarErrorUrls() {
      try {
        localStorage.setItem('im_avatar_error_urls', JSON.stringify(this.avatarErrorUrls))
      } catch (e) {
        console.warn('保存头像失败记录到 localStorage 失败', e)
      }
    },
    // 清理不再使用的失败头像 URL 记录
    cleanupOldErrorUrls() {
      const currentUrls = new Set(this.sessions.map(s => s.userAvatar).filter(Boolean))
      let hasChanges = false

      Object.keys(this.avatarErrorUrls).forEach(url => {
        if (!currentUrls.has(url)) {
          delete this.avatarErrorUrls[url]
          hasChanges = true
        }
      })

      if (hasChanges) {
        this.saveAvatarErrorUrls()
      }
    },
    formatLastMsg(msg) {
      if (!msg) return ''
      // 简单判断：如果是 http 开头的链接，当成图片
      if (/^https?:\/\//.test(msg)) {
        return '图片'
      }
      return msg
    },
    handleSelectSession(session) {
      // 隐藏右键菜单（如果正在显示）
      if (this.contextMenuVisible) {
        this.hideContextMenu()
      }
      if (this.activeSessionId === session.sessionId) return

      this.activeSessionId = session.sessionId

      // 本地清除未读数量
      const target = this.sessions.find(s => s.sessionId === session.sessionId)
      if (target && target.unreadCount > 0) {
        // 记录已清除未读标记的会话，保存清除时的未读数量
        this.clearedUnreadSessions[session.sessionId] = target.unreadCount
        this.$set(target, 'unreadCount', 0)
      }
      // 更新 store 中的选中会话ID
      this.$store.commit('imService/SET_ACTIVE_SESSION_ID', session.openImUserId || session.appUserId)
      this.loadHistory(session.openImUserId || session.appUserId)
    },
    // 鼠标移出消息气泡
    handleMsgBubbleLeave(msg) {
      // 如果移出的是当前右键点击的消息，且菜单没有被鼠标悬停，则隐藏菜单
      if (this.currentRightClickMsg && this.currentRightClickMsg.id === msg.id) {
        // 延迟一下，给鼠标移动到菜单上的时间
        setTimeout(() => {
          if (!this.menuHovered) {
            this.hideContextMenu()
          }
        }, 100)
      }
    },

    // 鼠标进入菜单
    handleMenuEnter() {
      this.menuHovered = true
    },

    // 鼠标离开菜单
    handleMenuLeave() {
      this.menuHovered = false
      // 鼠标离开菜单时，隐藏菜单
      this.hideContextMenu()
    },
    async loadHistory(openImUserId) {
      if (!openImUserId) {
        this.messages = []
        return
      }
      this.historyLoading = true
      this.messages = []
      try {
        const res = await getHistoryByService(openImUserId)
        if (!res || res.code !== 200) {
          this.$message.error(res && res.msg ? res.msg : '获取聊天记录失败')
          return
        }
        const list = res.data || []
        const sorted = [...list].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))

        // 过滤掉 isDelete === 1 的消息（只显示 isDelete 为 null 或 0 的消息）
        const filtered = sorted.filter(m => m.isDelete !== 1)

        this.messages = filtered.map(m => ({
          id: m.id,
          appUserId: m.appUserId,
          fromImId: m.fromImId,      // 发送者ID
          toImId: m.toImId,          // 接收者ID
          type: m.type,              // 1=客服，2=用户
          from: m.type === 1 ? 'cs' : 'user',  // 根据 type 判断是客服还是用户
          message: m.message,
          contentType: m.contentType,
          timestamp: m.timestamp,
          time: this.formatTime(m.timestamp)
        }))

        // 每次加载历史消息后都滚动到底部
        this.$nextTick(() => {
          setTimeout(() => {
            try {
              const scrollbar = this.$refs.historyScroll
              if (scrollbar) {
                // Element UI 的 el-scrollbar 需要先 update，再操作 wrap
                scrollbar.update()
                const wrap = scrollbar.wrap
                if (wrap) {
                  wrap.scrollTop = wrap.scrollHeight
                }
              }
            } catch (e) {
              console.warn('滚动到底部失败', e)
            }
          }, 100) // 延迟100ms，确保图片等资源加载完成
        })
      } catch (e) {
        this.$message.error(e.message || '请求聊天记录异常')
      } finally {
        this.historyLoading = false
      }
      // 更新最后消息时间戳和消息 ID 集合到 store（即使消息为空也要更新，设置为 null）
      if (this.messages.length > 0) {
        const lastMsg = this.messages[this.messages.length - 1]
        this.$store.commit('imService/SET_LAST_MESSAGE_TIMESTAMP', lastMsg.timestamp)
        // 初始化消息 ID 集合
        const messageIds = new Set(this.messages.map(m => m.id))
        this.$store.commit('imService/SET_LAST_MESSAGE_IDS', messageIds)
      } else {
        // 如果没有消息，将时间戳设置为 null，清空消息 ID 集合
        this.$store.commit('imService/SET_LAST_MESSAGE_TIMESTAMP', null)
        this.$store.commit('imService/SET_LAST_MESSAGE_IDS', new Set())
      }
    },

    // 处理轮询检测到的新聊天消息事件
    handleNewChatMessage(event) {
      // 只有当当前选中的会话匹配时才更新
      if (this.activeSessionId && event.detail && event.detail.sessionId === this.activeSessionId) {
        const newMessages = event.detail.messages || []
        const isFullSync = event.detail.isFullSync || false // 是否为完全同步（检测到删除消息）

        // 过滤掉 isDelete === 1 的消息，然后转换为组件需要的格式
        const filteredNewMessages = newMessages.filter(m => m.isDelete !== 1)

        // 将新消息转换为组件需要的格式
        const formattedNewMessages = filteredNewMessages.map(m => ({
          id: m.id,
          appUserId: m.appUserId,
          fromImId: m.fromImId,
          toImId: m.toImId,
          type: m.type, // 1 客服，2 用户
          from: m.type === 1 ? 'cs' : 'user',
          message: m.message,
          contentType: m.contentType, // 101 文本 102 图片
          timestamp: m.timestamp,
          time: this.formatTime(m.timestamp)
        }))

        // 检查当前是否在底部（距离底部 100px 以内视为在底部）
        const scrollbar = this.$refs.historyScroll
        let isNearBottom = false
        if (scrollbar && scrollbar.wrap) {
          const wrap = scrollbar.wrap
          const scrollTop = wrap.scrollTop
          const scrollHeight = wrap.scrollHeight
          const clientHeight = wrap.clientHeight
          isNearBottom = scrollHeight - scrollTop - clientHeight < 100
        }

        // 如果是完全同步（检测到删除消息），用服务器返回的消息列表替换本地列表
        if (isFullSync) {
          // 保留临时消息（本地发送的消息，id 以 'local_' 开头）
          const tempMessages = this.messages.filter(m =>
            m.id && m.id.toString().startsWith('local_')
          )

          // 检查临时消息是否需要替换为服务器返回的真实消息
          const tempMessagesToKeep = []
          const serverMessageIds = new Set(formattedNewMessages.map(m => m.id))

          tempMessages.forEach(tempMsg => {
            // 检查是否有匹配的服务器消息（通过消息内容、发送者、时间戳匹配）
            const matchedServerMsg = formattedNewMessages.find(serverMsg =>
              serverMsg.message === tempMsg.message &&
              serverMsg.from === tempMsg.from &&
              serverMsg.contentType === tempMsg.contentType &&
              Math.abs((serverMsg.timestamp || 0) - (tempMsg.timestamp || 0)) < 5000
            )

            if (!matchedServerMsg) {
              // 没有匹配的服务器消息，保留临时消息
              tempMessagesToKeep.push(tempMsg)
            }
          })

          // 合并服务器消息和保留的临时消息，然后排序
          const allMessages = [...formattedNewMessages, ...tempMessagesToKeep].sort(
            (a, b) => (a.timestamp || 0) - (b.timestamp || 0)
          )
          this.messages = allMessages

          // 更新最后消息时间戳到 store
          if (allMessages.length > 0) {
            const lastMsg = allMessages[allMessages.length - 1]
            this.$store.commit('imService/SET_LAST_MESSAGE_TIMESTAMP', lastMsg.timestamp)
          }

          // 如果用户在底部附近，自动滚动到底部
          if (isNearBottom) {
            this.$nextTick(() => {
              setTimeout(() => {
                try {
                  if (scrollbar) {
                    scrollbar.update()
                    const wrap = scrollbar.wrap
                    if (wrap) {
                      wrap.scrollTop = wrap.scrollHeight
                    }
                  }
                } catch (e) {
                  console.warn('滚动到底部失败', e)
                }
              }, 50)
            })
          }
        } else {
          // 非完全同步模式：只添加新消息（保持原有逻辑）
          if (formattedNewMessages.length === 0) return

          // 获取现有消息的 ID 集合，用于去重
          const existingIds = new Set(this.messages.map(m => m.id))

          // 检查是否有临时消息（本地发送的消息，id 以 'local_' 开头）需要替换
          const messagesToReplace = [] // 需要替换的临时消息索引
          const messagesToAdd = [] // 需要添加的新消息

          formattedNewMessages.forEach(newMsg => {
            if (existingIds.has(newMsg.id)) {
              // 如果 id 已存在，跳过
              return
            }

            // 检查是否是刚发送的本地消息（通过消息内容、发送者、时间戳匹配）
            // 临时消息的 id 以 'local_' 开头
            const tempMsgIndex = this.messages.findIndex(m => {
              if (!m.id || !m.id.toString().startsWith('local_')) {
                return false
              }
              // 匹配条件：消息内容相同、发送者相同、时间戳接近（5秒内）
              return (
                m.message === newMsg.message &&
                m.from === newMsg.from &&
                m.contentType === newMsg.contentType &&
                Math.abs((m.timestamp || 0) - (newMsg.timestamp || 0)) < 5000
              )
            })

            if (tempMsgIndex !== -1) {
              // 找到匹配的临时消息，标记为替换
              messagesToReplace.push({ index: tempMsgIndex, newMsg })
            } else {
              // 没有匹配的临时消息，作为新消息添加
              messagesToAdd.push(newMsg)
            }
          })

          // 替换临时消息和添加新消息
          if (messagesToReplace.length > 0 || messagesToAdd.length > 0) {
            // 先替换临时消息
            if (messagesToReplace.length > 0) {
              // 从后往前替换，避免索引变化
              messagesToReplace.sort((a, b) => b.index - a.index)
              messagesToReplace.forEach(({ index, newMsg }) => {
                this.$set(this.messages, index, newMsg)
              })
            }

            // 再添加新消息
            if (messagesToAdd.length > 0) {
              this.messages.push(...messagesToAdd)
            }

            // 最后排序
            const allMessages = [...this.messages].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
            this.messages = allMessages

            // 更新最后消息时间戳到 store
            const lastMsg = allMessages[allMessages.length - 1]
            this.$store.commit('imService/SET_LAST_MESSAGE_TIMESTAMP', lastMsg.timestamp)

            // 如果用户在底部附近，自动滚动到底部
            if (isNearBottom) {
              this.$nextTick(() => {
                setTimeout(() => {
                  try {
                    if (scrollbar) {
                      scrollbar.update()
                      const wrap = scrollbar.wrap
                      if (wrap) {
                        wrap.scrollTop = wrap.scrollHeight
                      }
                    }
                  } catch (e) {
                    console.warn('滚动到底部失败', e)
                  }
                }, 50)
              })
            }
          }
        }
      }
    },
    // 处理右键点击
    // 处理右键点击
    handleRightClick(event, msg) {
      // 阻止默认右键菜单
      event.preventDefault()

      // 保存当前点击的消息
      this.currentRightClickMsg = msg

      // 菜单的预估宽度（两个按钮的宽度，大约 120px）
      const menuWidth = 120
      const menuHeight = 32

      // 获取屏幕尺寸
      const screenWidth = window.innerWidth
      const screenHeight = window.innerHeight

      // 初始位置（鼠标位置）
      let x = event.clientX
      let y = event.clientY

      // 判断消息是在左侧还是右侧（客服消息在右侧）
      const isRightMessage = msg.from === 'cs'

      // 如果是右侧消息，菜单显示在消息左侧
      if (isRightMessage) {
        x = event.clientX - menuWidth
        // 如果超出左边界，则显示在鼠标右侧
        if (x < 0) {
          x = event.clientX
        }
      } else {
        // 左侧消息，菜单显示在鼠标右侧
        // 如果超出右边界，则显示在鼠标左侧
        if (x + menuWidth > screenWidth) {
          x = event.clientX - menuWidth
        }
      }

      // 检查垂直方向是否超出边界
      if (y + menuHeight > screenHeight) {
        y = screenHeight - menuHeight - 10 // 留出 10px 边距
      }
      if (y < 0) {
        y = 10 // 留出 10px 边距
      }

      // 设置菜单位置
      this.contextMenuX = x
      this.contextMenuY = y

      // 显示菜单
      this.contextMenuVisible = true
      // 重置悬停状态
      this.menuHovered = false
      this.msgBubbleHovered = true

      // 点击其他地方时隐藏菜单
      this.$nextTick(() => {
        document.addEventListener('click', this.hideContextMenu)
      })
    },

    // 隐藏右键菜单
    hideContextMenu(event) {
      // 如果点击的是菜单本身或菜单内的元素，不隐藏
      if (event && event.target) {
        const menuElement = this.$el.querySelector('.context-menu')
        if (
          menuElement &&
          event.target instanceof Node &&            // 新增：确保是 DOM 节点
          (menuElement === event.target || menuElement.contains(event.target))
        ) {
          return // 点击的是菜单，不隐藏
        }
      }
      this.contextMenuVisible = false
      this.menuHovered = false
      this.msgBubbleHovered = false
      this.currentRightClickMsg = null
      document.removeEventListener('click', this.hideContextMenu)
    },

    // 处理右键菜单选择
    async handleContextMenuSelect(action) {
      // 先保存消息，因为 hideContextMenu 会清空 currentRightClickMsg
      const msg = this.currentRightClickMsg

      // 隐藏菜单
      this.hideContextMenu()

      // 检查消息是否存在
      if (!msg || !msg.id) {
        return
      }

      // 删除和撤回都调用同一个接口
      await this.revokeMessage(msg, action)
    },

    // 撤回/删除消息
    async revokeMessage(msg, actionType) {
      if (!msg || !msg.id) {
        this.$message.error('消息ID不存在')
        return
      }

      // 获取 appUserId（当前会话的用户ID）
      const appUserId = this.activeSession?.appUserId || this.activeSession?.openImUserId
      if (!appUserId) {
        this.$message.error('未获取到用户ID')
        return
      }

      try {
        const res = await revokeMessage({
          appUserId: appUserId,
          messageId: msg.id
        })

        if (res && res.code === 200) {
          // 从消息列表中移除这条消息
          const index = this.messages.findIndex(m => m.id === msg.id)
          if (index !== -1) {
            this.messages.splice(index, 1)
          }

          // 同步更新左侧会话列表的最新消息（如果删除的是最后一条）
          const session = this.sessions.find(s => s.sessionId === appUserId)
          if (session && this.messages.length > 0) {
            const lastMsg = this.messages[this.messages.length - 1]
            session.lastMsg = lastMsg.message
            session.lastMsgDisplay = this.formatLastMsg(lastMsg.message)
            session.lastTime = this.formatTime(lastMsg.timestamp)
          } else if (session && this.messages.length === 0) {
            // 如果所有消息都被删除了
            session.lastMsg = ''
            session.lastMsgDisplay = '暂无消息'
            session.lastTime = ''
          }

          // 根据操作类型显示不同的提示
          if (actionType === 'revoke') {
            this.$message.success('撤回成功')
          } else if (actionType === 'delete') {
            this.$message.success('删除成功')
          }
        } else {
          this.$message.error(res?.msg || '操作失败')
        }
      } catch (e) {
        console.error('撤回消息失败', e)
        this.$message.error(e.response?.data?.msg || e.message || '操作异常')
      }
    },
    // 公共发送函数（文本/图片都用它）
    async sendMessageCore({ message, contentType, width, height }) {
      if (!this.activeSession) return

      const toImId = this.activeSession.openImUserId || this.activeSession.appUserId // 用户ID

      if (!toImId) {
        this.$message.error('未获取到用户ID')
        return
      }

      this.sending = true
      try {
        const fromImId = this.activeSession.customerUserId // 从会话数据中获取客服ID
        const payload = {
          fromImId,        // 添加：客服ID（从 customerUserId 获取）
          toImId,          // 用户ID
          type: 1,         // 添加：1 表示客服发送的消息（用户是 2）
          message,
          contentType,
          width,
          height
        }

        const res = await sendByService(payload)
        if (!res || res.code !== 200) {
          this.$message.error(res && res.msg ? res.msg : '发送失败')
          return
        }

        // 优先使用服务器返回的时间戳，如果没有则使用本地时间戳
        const serverTimestamp = res.data?.timestamp || res.data?.data?.timestamp || Date.now()
        const now = Date.now()

        // 记录发送的消息到 store，用于判断是否是自己发送的消息（避免播放提示音）
        // 使用服务器时间戳（如果可用），否则使用本地时间戳
        this.$store.commit('imService/RECORD_SENT_MESSAGE', {
          appUserId: toImId,
          timestamp: serverTimestamp
        })

        this.messages.push({
          id: 'local_' + now,
          appUserId: toImId,
          toImId,
          type: 1,
          from: 'cs',
          message,
          contentType,
          width,
          height,
          timestamp: now,
          time: this.formatTime(now)
        })

        // 同步更新左侧会话列表的最新消息和时间
        const session = this.sessions.find(s => s.sessionId === toImId)
        if (session) {
          session.lastMsg = message
          session.lastMsgDisplay = this.formatLastMsg(message)
          session.lastTime = this.formatTime(now)
        }

        this.$nextTick(() => {
          try {
            const wrap = this.$refs.historyScroll && this.$refs.historyScroll.wrap
            if (wrap) wrap.scrollTop = wrap.scrollHeight
          } catch (e) { }
        })
      } catch (e) {
        console.error('sendByService error', e.response && e.response.data)
        this.$message.error(e.response?.data?.msg || e.message || '发送异常')
      } finally {
        this.sending = false
      }
    },

    // 文本：回车快捷键
    handleKeydown(e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        this.handleSendText()
      }
    },

    // 文本发送
    async handleSendText() {
      const text = (this.draft || '').trim()
      if (!text) return
      await this.sendMessageCore({
        message: text,
        contentType: 101
      })
      this.draft = ''
    },

    // 上传成功后发送图片（给 el-upload 用）
    async handleUploadSuccess(res) {
      const imgUrl = res.url || res.data?.url
      if (!imgUrl) {
        this.$message.error('上传成功但未获得图片地址')
        return
      }

      const getSize = url =>
        new Promise(resolve => {
          const img = new Image()
          img.onload = () => resolve({ width: img.width, height: img.height })
          img.onerror = () => resolve({ width: undefined, height: undefined })
          img.src = url
        })

      const { width, height } = await getSize(imgUrl)

      await this.sendMessageCore({
        message: imgUrl,
        contentType: 102,
        width,
        height
      })
    },

    // 粘贴图片发送
    async handlePaste(e) {
      const clipboardData = e.clipboardData || window.clipboardData
      if (!clipboardData || !clipboardData.items) return

      const items = Array.from(clipboardData.items)
      const imgItem = items.find(item => item.type.indexOf('image') !== -1)
      if (!imgItem) return // 没有图片，正常粘贴文本

      e.preventDefault() // 阻止图片 base64 粘到输入框

      const file = imgItem.getAsFile()
      if (!file) return

      try {
        const formData = new FormData()
        formData.append('file', file)

        // 直接调用后端 /system/oss/upload 接口
        const res = await request({
          url: '/system/oss/upload',
          method: 'post',
          data: formData,
          headers: { 'Content-Type': 'multipart/form-data' }
        })

        await this.handleUploadSuccess(res)
      } catch (err) {
        console.error('粘贴图片上传失败', err)
        this.$message.error('粘贴图片上传失败')
      }
    },
    // 头像加载失败处理
    handleAvatarError(sessionId) {
      const session = this.sessions.find(s => s.sessionId === sessionId)
      if (session && session.userAvatar) {
        // 保存到 localStorage
        this.avatarErrorUrls[session.userAvatar] = true
        this.saveAvatarErrorUrls()
      }
      // 标记该会话的头像加载失败
      this.$set(this.avatarErrorMap, sessionId, true)
    },
    formatTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      if (Number.isNaN(d.getTime())) return ''
      const pad = n => (n < 10 ? '0' + n : '' + n)
      return (
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
        `${pad(d.getHours())}:${pad(d.getMinutes())}`
      )
    }
  }
}
</script>
<style scoped>
.context-menu {
  position: fixed;
  /* 去掉背景、边框、阴影、内边距等装饰样式 */
  display: inline-block;
}

.context-menu .el-button-group {
  display: flex;
  /* 确保按钮组横向排列 */
}


.cs-board-container {
  display: flex;
  min-height: max(600px, calc(100vh - 50px));
  height: calc(100vh - 50px);
  max-height: 100vh;
  background: #fff;
  border-radius: 4px;
  overflow: hidden;
}

/* 左侧 */
.cs-sidebar {
  width: 300px;
  border-right: 1px solid #ebeef5;
  display: flex;
  flex-direction: column;
}

.cs-search {
  padding: 12px;
  border-bottom: 1px solid #ebeef5;
}

.cs-session-list {
  flex: 1;
  /* 确保 flex 子元素能正确收缩 */
  min-height: 0;
  overflow: hidden;
}

.cs-session-item {
  padding: 10px 12px;
  border-bottom: 1px solid #f5f7fa;
  cursor: pointer;
  transition: background-color 0.2s;
  position: relative;
}

.cs-session-item:hover {
  background-color: #f5f7fa;
}

.cs-session-item.active {
  background-color: #ecf5ff;
}

.cs-session-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.cs-user-info {
  display: flex;
  align-items: center;
}

.cs-user-text {
  display: flex;
  flex-direction: column;
}

.cs-last-msg {
  font-size: 12px;
  color: #666;
  margin-top: 2px;
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cs-avatar {
  margin-right: 8px;
}

.cs-user-name {
  font-weight: 500;
  font-size: 13px;
}

.cs-time {
  color: #999;
  font-size: 12px;
}

.cs-last-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 4px;
}

.cs-last-msg {
  font-size: 12px;
  color: #666;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cs-unread-badge {
  position: absolute;
  top: 6px;
  /* 根据视觉微调 */
  right: 10px;
}

.cs-empty {
  padding: 16px;
  text-align: center;
  color: #999;
}

/* 右侧 */
.cs-chat-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.cs-chat-header {
  padding: 10px 16px;
  border-bottom: 1px solid #ebeef5;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.cs-chat-user {
  display: flex;
  align-items: center;
}

.cs-avatar-large {
  margin-right: 10px;
}

.cs-chat-user-info {
  display: flex;
  flex-direction: column;
}

.cs-chat-name {
  font-weight: 600;
}

.cs-chat-sub {
  font-size: 12px;
  color: #909399;
}

.cs-chat-time {
  font-size: 12px;
  color: #999;
}

.cs-chat-body {
  flex: 1;
  padding: 12px 16px;
  background: #f5f7fa;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.cs-history-loading {
  padding: 16px;
  text-align: center;
  color: #999;
}

.cs-history-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  max-height: 100%;
}

/* 聊天气泡：用户在左，客服在右 */
.cs-msg-row {
  display: flex;
  margin: 8px 0;
}

.cs-msg-row.left {
  justify-content: flex-start;
}

.cs-msg-row.right {
  justify-content: flex-end;
}

.cs-msg-bubble {
  max-width: 70%;
  padding: 8px 10px;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}

.cs-msg-row.right .cs-msg-bubble {
  background: #409eff;
  color: #fff;
  border-radius: 8px !important;
  margin-right: 5px;
}

/* 图片消息：去掉气泡背景和内边距 */
.cs-msg-bubble-image {
  padding: 0;
  background: transparent;
  box-shadow: none;
}

.cs-msg-row.right .cs-msg-bubble-image {
  background: transparent;
}

.cs-msg-text {
  word-break: break-all;
  font-size: 15px;
}

.cs-msg-image-wrap {
  max-width: 240px;
  display: inline-block;
}

.cs-msg-image {
  max-width: 100%;
  height: auto;
  border-radius: 6px;
  display: block;
}

.cs-msg-time {
  margin-top: 4px;
  font-size: 11px;
  opacity: 0.75;
  text-align: right;
}

/* 发送栏 */
.cs-input-bar {
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  border-top: 1px solid #ebeef5;
  background: #fff;
  flex-shrink: 0;
}

.cs-input-bar .el-button {
  height: 54px;
}

.cs-upload {
  align-self: flex-end;
}

.cs-chat-empty {
  align-items: center;
  justify-content: center;
  color: #999;
}

/* 让图片消息的时间用深色 */
.cs-msg-bubble-image .cs-msg-time {
  color: #606266;
}

/* 隐藏聊天区域滚动条（使用深度选择器穿透 scoped） */
::v-deep .cs-history-scroll .el-scrollbar__bar {
  display: none !important;
}

::v-deep .cs-history-scroll .el-scrollbar__wrap {
  scrollbar-width: none;
  /* Firefox */
  -ms-overflow-style: none;
  /* IE 10+ */
}

::v-deep .cs-history-scroll .el-scrollbar__wrap::-webkit-scrollbar {
  display: none;
  /* Chrome Safari */
}

/* 隐藏左侧会话列表滚动条 */
::v-deep .cs-session-list .el-scrollbar__bar {
  display: none !important;
}

::v-deep .cs-session-list .el-scrollbar__wrap {
  scrollbar-width: none;
  -ms-overflow-style: none;
}

::v-deep .cs-session-list .el-scrollbar__wrap::-webkit-scrollbar {
  display: none;
}

/* 没有头像时，头像背景为蓝色 */
::v-deep .cs-avatar-no-img {
  background-color: #409eff !important;
  color: #fff !important;
}

::v-deep .cs-avatar-large.cs-avatar-no-img {
  background-color: #409eff !important;
  color: #fff !important;
}
</style>