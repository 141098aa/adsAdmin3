// src/api/imService.js
import request from '@/utils/request'

// 获取客服的会话列表（左侧）
export function getSessionsByService() {
  return request({
    url: '/admin/chat/sessionsByService',
    method: 'get'
  })
}

// 获取某个用户的历史消息（右侧）
export function getHistoryByService(openImUserId) {
  return request({
    url: `/admin/chat/historyByService/${openImUserId}`,
    method: 'get'
  })
}

// 发送消息
export function sendByService(data) {
  return request({
    url: '/admin/chat/sendByService',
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
