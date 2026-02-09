import request from '@/utils/request'

// Mock 开关
const USE_MOCK = false // 改为 false 使用真实接口

// 获取新消息提示
export const getNewTips = (lastTimestamp) => {
  // Mock 模式
  if (USE_MOCK) {
    return Promise.resolve({
      code: 200,
      msg: '操作成功',
      data: [
        {
          tip_message: '您有1条实名审核',
          tip_content_num: 1,
          tip_url: '/user/kyc'
        },
        {
          tip_message: '您有1条待处理订单',
          tip_content_num: 1,
          tip_url: '/order/list'
        },
        {
          tip_message: '您有1条待审核提现',
          tip_content_num: 1,
          tip_url: '/withdraw/list'
        }
      ]
    })
  }

  // 真实接口
  return request({
    url: 'system/tip/getNewTips',
    method: 'get',
    params: {
      lastTimestamp: lastTimestamp
    }
  })
}