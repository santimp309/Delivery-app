import { api } from './api'

export function createOrder(payload) {
  return api.post('/orders', payload)
}

export function fetchOrders(status = null) {
  const query = status ? `?status=${encodeURIComponent(status)}` : ''
  return api.get(`/orders${query}`)
}

export function fetchOrderById(orderId) {
  return api.get(`/orders/${orderId}`)
}

export function updateOrderStatus(orderId, status) {
  return api.patch(`/orders/${orderId}/status`, { status })
}
