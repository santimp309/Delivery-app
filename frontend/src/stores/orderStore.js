import { defineStore } from 'pinia'
import * as orderService from '../services/orderService'

export const useOrderStore = defineStore('orders', {
  state: () => ({
    orders: [],
    selectedOrder: null,
    statusFilter: null,
    loading: false,
    error: null
  }),
  getters: {
    hasOrders: (state) => state.orders.length > 0
  },
  actions: {
    async fetchOrders(status = this.statusFilter) {
      this.statusFilter = status ?? null
      this.loading = true
      this.error = null

      try {
        const { orders } = await orderService.fetchOrders(this.statusFilter)
        this.orders = orders
      } catch (error) {
        this.error = error.message
        throw error
      } finally {
        this.loading = false
      }
    },
    async fetchOrderDetail(orderId) {
      this.loading = true
      this.error = null

      try {
        this.selectedOrder = await orderService.fetchOrderById(orderId)
      } catch (error) {
        this.error = error.message
        throw error
      } finally {
        this.loading = false
      }
    },
    async createOrder(payload) {
      this.loading = true
      this.error = null

      try {
        const created = await orderService.createOrder(payload)

        if (!this.statusFilter || created.status === this.statusFilter) {
          this.orders.unshift(created)
        }

        return created
      } catch (error) {
        this.error = error.message
        throw error
      } finally {
        this.loading = false
      }
    },
    async changeStatus(orderId, status) {
      this.loading = true
      this.error = null

      try {
        const updated = await orderService.updateOrderStatus(orderId, status)
        this.syncOrder(updated)
        return updated
      } catch (error) {
        this.error = error.message
        throw error
      } finally {
        this.loading = false
      }
    },
    syncOrder(updated) {
      const index = this.orders.findIndex((order) => order.id === updated.id)
      const matchesFilter = !this.statusFilter || updated.status === this.statusFilter

      if (index !== -1 && matchesFilter) {
        this.orders[index] = updated
      }

      if (index !== -1 && !matchesFilter) {
        this.orders.splice(index, 1)
      }

      if (this.selectedOrder?.id === updated.id) {
        this.selectedOrder = updated
      }
    },
    clearSelectedOrder() {
      this.selectedOrder = null
    }
  }
})
