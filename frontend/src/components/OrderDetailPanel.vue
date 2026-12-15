<script setup>
import { formatAmount, formatDate } from '../utils/orders'
import OrderStatusBadge from './OrderStatusBadge.vue'

defineProps({
  order: { type: Object, required: true }
})

const emit = defineEmits(['close'])

function itemSubtotal(item) {
  return (Number(item.quantity) || 0) * (Number(item.unit_price) || 0)
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <section
      class="order-detail"
      role="dialog"
      aria-modal="true"
      :aria-label="`Detalle del pedido ${order.id}`"
    >
      <header class="order-detail__header">
        <h2>Pedido #{{ order.id }}</h2>
        <OrderStatusBadge :status="order.status" />
        <button type="button" class="btn btn--ghost" @click="emit('close')">Cerrar</button>
      </header>

      <dl class="order-detail__meta">
        <div>
          <dt>Dirección de entrega</dt>
          <dd>{{ order.delivery_address }}</dd>
        </div>
        <div v-if="order.notes">
          <dt>Notas</dt>
          <dd>{{ order.notes }}</dd>
        </div>
        <div>
          <dt>Creado</dt>
          <dd>{{ formatDate(order.created_at) }}</dd>
        </div>
        <div>
          <dt>Actualizado</dt>
          <dd>{{ formatDate(order.updated_at) }}</dd>
        </div>
      </dl>

      <table class="order-detail__items">
        <thead>
          <tr>
            <th>Producto</th>
            <th>Cantidad</th>
            <th>Precio unitario</th>
            <th>Subtotal</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(item, index) in order.items" :key="index">
            <td>{{ item.name }}</td>
            <td>{{ item.quantity }}</td>
            <td>{{ formatAmount(item.unit_price) }}</td>
            <td>{{ formatAmount(itemSubtotal(item)) }}</td>
          </tr>
        </tbody>
      </table>

      <p class="order-detail__total">Total: {{ formatAmount(order.total_amount) }}</p>
    </section>
  </div>
</template>
