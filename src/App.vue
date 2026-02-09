<template>
  <div id="app">
    <router-view />
    <theme-picker />
  </div>
</template>

<script>
import ThemePicker from "@/components/ThemePicker";
import { mapActions } from 'vuex'
import audioPlayer from '@/utils/audio'

// 解锁音频播放权限
let audioUnlocked = false
const unlockAudio = () => {
  if (audioUnlocked) return

  try {
    const audioSrc = require('@/assets/audio/notification.mp3')

    // 使用独立的 Audio 对象解锁
    const audio = new Audio(audioSrc)
    audio.volume = 0
    audio.play().then(() => {
      audioUnlocked = true

      // 同时初始化 audioPlayer
      audioPlayer.unlocked = true
      audioPlayer.audioSrc = audioSrc
      audioPlayer.audio = new Audio(audioSrc) // 初始化 audio 对象
      audioPlayer.audio.volume = audioPlayer.volume
      audioPlayer.audio.preload = 'auto'

      console.log('[App] 音频播放权限已解锁')
    }).catch(() => { })
  } catch (error) {
    console.error('解锁音频失败:', error)
  }
}

// 用户第一次点击或按键时解锁
document.addEventListener('click', unlockAudio, { once: true })
document.addEventListener('keydown', unlockAudio, { once: true })

export default {
  name: "App",
  mounted() {
    // 启动消息轮询
    this.startNotificationPolling()

    // 页面可见性变化时控制轮询
    document.addEventListener('visibilitychange', this.handleVisibilityChange)
  },
  beforeDestroy() {
    // 停止轮询
    this.stopNotificationPolling()
    document.removeEventListener('visibilitychange', this.handleVisibilityChange)
  },
  methods: {
    ...mapActions('notification', ['startPolling', 'stopPolling']),
    startNotificationPolling() {
      this.startPolling()
    },
    stopNotificationPolling() {
      this.stopPolling()
    },
    handleVisibilityChange() {
      if (document.hidden) {
        // 页面隐藏时停止轮询
        this.stopPolling()
      } else {
        // 页面显示时恢复轮询
        this.startPolling()
      }
    }
  },
  components: { ThemePicker },
  metaInfo() {
    return {
      title: this.$store.state.settings.dynamicTitle && this.$store.state.settings.title,
      titleTemplate: title => {
        return title ? `${title} - ${process.env.VUE_APP_TITLE}` : process.env.VUE_APP_TITLE
      }
    }
  }
};
</script>
<style scoped>
#app .theme-picker {
  display: none;
}
</style>
