<script setup>
import { onMounted } from 'vue'
import { useAuthStore } from '../stores/authStore'
import { useOrderStore } from '../stores/orderStore'
import OrderDetailPanel from '../components/OrderDetailPanel.vue'
import OrderStatusBadge from '../components/OrderStatusBadge.vue'
import { FILTER_OPTIONS, OPERATOR_TRANSITIONS, formatAmount, formatDate } from '../utils/orders'

const auth = useAuthStore()
const order = useOrderStore()

onMounted(() => {
  order.clearSelectedOrder()
  order.fetchOrders().catch(() => {})
})

function transitionsFor(status) {
  return OPERATOR_TRANSITIONS[status] ?? []
}

async function handleFilterChange(event) {
  try {
    await order.fetchOrders(event.target.value || null)
  } catch {}
}

async function openDetail(orderId) {
  try {
    await order.fetchOrderDetail(orderId)
  } catch {}
}

async function applyTransition(orderId, transition) {
  if (transition.to === 'rejected' && !window.confirm('¿Seguro que deseas rechazar este pedido?')) {
    return
  }

  try {
    await order.changeStatus(orderId, transition.to)
  } catch {}
}
</script>

<template>
  <section class="dashboard">
    <div>
      <h1>Panel del operador</h1>
      <p>Hola, {{ auth.user?.name }}. Revisa, confirma y despacha los pedidos.</p>
    </div>

    <p v-if="order.error" class="alert alert--error">{{ order.error }}</p>

    <div class="orders-header">
      <h2>Pedidos</h2>
      <div class="form-field form-field--inline">
        <label for="operator-status-filter">Estado</label>
        <select
          id="operator-status-filter"
          :value="order.statusFilter ?? ''"
          @change="handleFilterChange"
        >
          <option
            v-for="option in FILTER_OPTIONS"
            :key="option.label"
            :value="option.value ?? ''"
          >
            {{ option.label }}
          </option>
        </select>
      </div>
    </div>

    <p v-if="order.loading" class="muted">Cargando…</p>
    <p v-if="!order.loading && !order.hasOrders" class="muted">No hay pedidos para este filtro.</p>

    <ul v-if="order.hasOrders" class="order-list">
      <li v-for="item in order.orders" :key="item.id" class="order-card">
        <div class="order-card__header">
          <span class="order-card__title">Pedido #{{ item.id }} · Cliente {{ item.user_id }}</span>
          <OrderStatusBadge :status="item.status" />
        </div>
        <p class="order-card__address">{{ item.delivery_address }}</p>
        <p class="order-card__meta">
          {{ formatAmount(item.total_amount) }} · {{ formatDate(item.created_at) }}
        </p>
        <div class="order-card__actions">
          <button type="button" class="btn btn--ghost" @click="openDetail(item.id)">
            Ver detalle
          </button>
          <button
            v-for="transition in transitionsFor(item.status)"
            :key="transition.to"
            type="button"
            class="btn"
            :class="`btn--${transition.variant}`"
            :disabled="order.loading"
            @click="applyTransition(item.id, transition)"
          >
            {{ transition.label }}
          </button>
        </div>
      </li>
    </ul>

    <OrderDetailPanel
      v-if="order.selectedOrder"
      :order="order.selectedOrder"
      @close="order.clearSelectedOrder()"
    />
  </section>
</template>
