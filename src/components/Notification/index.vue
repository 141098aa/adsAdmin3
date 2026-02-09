<template>
  <div class="notification-container">
    <transition-group name="notification" tag="div">
      <div v-for="notification in notifications" :key="notification.id" class="notification-item"
        :class="`notification-${notification.type}`">
        <div class="notification-content">
          <div class="notification-text" v-html="notification.content"></div>
          <div class="notification-actions">
            <el-button v-if="notification.link" type="text" size="small" @click="handleView(notification)">
              查看
            </el-button>
            <i class="el-icon-close notification-close" @click="handleClose(notification.id)"></i>
          </div>
        </div>
      </div>
    </transition-group>
  </div>
</template>

<script>
import { mapState, mapActions } from 'vuex'

export default {
  name: 'Notification',
  computed: {
    ...mapState('notification', ['notifications'])
  },
  methods: {
    ...mapActions('notification', ['removeNotification']),
    handleView(notification) {
      if (notification.link) {
        // 跳转
        this.$router.push(notification.link)

        // 点击查看后，移除该通知（数量清0）
        this.removeNotification(notification.id)
      }
    },
    handleClose(id) {
      this.removeNotification(id)
    }
  }
}
</script>

<style scoped>
.notification-container {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 3000;
  display: flex;
  flex-direction: column-reverse;
  /* 新消息在上方 */
  max-width: 400px;
}

.notification-item {
  background: #fff;
  border-radius: 4px;
  box-shadow: 0 2px 12px 0 rgba(0, 0, 0, 0.1);
  margin-bottom: 10px;
  padding: 15px;
  min-width: 300px;
  animation: slideIn 0.3s ease-out;
}

.notification-content {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.notification-text {
  flex: 1;
  word-break: break-word;
  margin-right: 10px;
}

.notification-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.notification-close {
  cursor: pointer;
  color: #909399;
  font-size: 16px;
}

.notification-close:hover {
  color: #606266;
}

/* 消息类型样式 */
.notification-info {
  /* border-left: 4px solid #409eff; */
}

.notification-success {
  border-left: 4px solid #67c23a;
}

.notification-warning {
  border-left: 4px solid #e6a23c;
}

.notification-error {
  border-left: 4px solid #f56c6c;
}

/* 进入动画 */
.notification-enter-active {
  animation: slideIn 0.3s ease-out;
}

.notification-leave-active {
  animation: slideOut 0.3s ease-in;
}

@keyframes slideIn {
  from {
    transform: translateX(100%);
    opacity: 0;
  }

  to {
    transform: translateX(0);
    opacity: 1;
  }
}

@keyframes slideOut {
  from {
    transform: translateX(0);
    opacity: 1;
  }

  to {
    transform: translateX(100%);
    opacity: 0;
  }
}
</style>