// src/api/customerBoard.js
import request from '@/utils/request'

export function getCsSessions() {
  return request({
    url: '/admin/chat/sessions',   // 你的真实接口
    method: 'get'
  })
}

// 获取某个用户的聊天历史：
export function getChatHistory(openImUserId) {
  return request({
    url: `/admin/chat/history/${openImUserId}`,
    method: 'get'
  })
}
//发送消息
export function sendChatMessage(data) {
  return request({
    url: '/admin/chat/send',
    method: 'post',
    data
  })
}
// 撤回/删除消息
export function revokeMessage(data) {
  return request({
    url: '/admin/chat/revokeMsg',
    method: 'post',
    data
  })
}