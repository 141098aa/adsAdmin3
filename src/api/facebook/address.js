import request from '@/utils/request'

// 查询系统用户地址列表
export function listAddress(query) {
  return request({
    url: '/system/address/list',
    method: 'get',
    params: query
  })
}

// 查询系统用户地址详细
export function getAddress(id) {
  return request({
    url: '/system/address/' + id,
    method: 'get'
  })
}

// 新增系统用户地址
export function addAddress(data) {
  return request({
    url: '/system/address',
    method: 'post',
    data: data
  })
}

// 修改系统用户地址
export function updateAddress(data) {
  return request({
    url: '/system/address',
    method: 'put',
    data: data
  })
}

// 删除系统用户地址
export function delAddress(id) {
  return request({
    url: '/system/address/' + id,
    method: 'delete'
  })
}

// 查询系统用户列表
export function getSysUser() {
  return request({
    url: '/system/user/getSysUser',
    method: 'get'
  })
}

// 查询链路列表
export function getChains() {
  return request({
    url: '/system/user/getChains',
    method: 'get'
  })
}

// 查询币种列表
export function getCoins() {
  return request({
    url: '/system/user/getCoins',
    method: 'get'
  })
}