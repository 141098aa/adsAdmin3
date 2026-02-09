class AudioPlayer {
  constructor() {
    this.audio = null
    this.volume = 0.5
    this.unlocked = false
    this.audioSrc = null
  }

  // 解锁音频播放权限
  unlock(src) {
    if (this.unlocked) return

    this.audioSrc = src

    try {
      const audio = new Audio(src)
      // 静音播放，目的是解锁权限
      audio.volume = 0
      audio.play().then(() => {
        // 立即暂停
        audio.pause()
        audio.currentTime = 0
        this.unlocked = true
        console.log('[Audio] 音频播放权限已解锁')
      }).catch(() => {
        // 即使失败也没关系
      })
    } catch (error) {
      console.error('解锁音频失败:', error)
    }
  }

  init(src) {
    if (!this.audio) {
      this.audio = new Audio(src)
      this.audio.volume = this.volume
      this.audio.preload = 'auto'
    }
    return this.audio
  }

  play(src) {
    try {
      const audioSrc = src || this.audioSrc
      if (!audioSrc) {
        console.warn('音频源未设置')
        return
      }

      // 每次都创建新的 Audio 对象，确保能播放
      const audio = new Audio(audioSrc)
      audio.volume = this.volume
      audio.currentTime = 0

      // 尝试播放
      audio.play().then(() => {
        //console.log('[Audio] 铃声播放成功')
      }).catch(error => {
        console.warn('播放铃声失败:', error)
        // 如果失败，可能是权限问题，尝试解锁
        if (!this.unlocked) {
          this.unlock(audioSrc)
        }
      })
    } catch (error) {
      console.error('播放铃声错误:', error)
    }
  }

  stop() {
    if (this.audio) {
      this.audio.pause()
      this.audio.currentTime = 0
    }
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, volume))
    if (this.audio) {
      this.audio.volume = this.volume
    }
  }
}

export default new AudioPlayer()