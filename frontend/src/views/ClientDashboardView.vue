<script setup>
import { computed, onMounted, reactive } from 'vue'
import { useAuthStore } from '../stores/authStore'
import { useOrderStore } from '../stores/orderStore'
import OrderDetailPanel from '../components/OrderDetailPanel.vue'
import OrderStatusBadge from '../components/OrderStatusBadge.vue'
import { FILTER_OPTIONS, formatAmount, formatDate } from '../utils/orders'

const auth = useAuthStore()
const order = useOrderStore()

const MIN_ITEM_QUANTITY = 1
const MIN_UNIT_PRICE = 0.01

function createEmptyItem() {
  return { name: '', quantity: MIN_ITEM_QUANTITY, unit_price: null }
}

const form = reactive({
  delivery_address: '',
  notes: '',
  items: [createEmptyItem()]
})

const estimatedTotal = computed(() =>
  form.items.reduce(
    (total, item) => total + (Number(item.quantity) || 0) * (Number(item.unit_price) || 0),
    0
  )
)

onMounted(() => {
  order.clearSelectedOrder()
  order.fetchOrders().catch(() => {})
})

function addItem() {
  form.items.push(createEmptyItem())
}

function removeItem(index) {
  if (form.items.length > 1) {
    form.items.splice(index, 1)
  }
}

function resetForm() {
  form.delivery_address = ''
  form.notes = ''
  form.items = [createEmptyItem()]
}

async function handleCreateOrder() {
  const payload = {
    delivery_address: form.delivery_address,
    notes: form.notes,
    items: form.items.map((item) => ({
      name: item.name,
      quantity: Number(item.quantity),
      unit_price: Number(item.unit_price)
    }))
  }

  try {
    await order.createOrder(payload)
    resetForm()
  } catch {}
}

async function openDetail(orderId) {
  try {
    await order.fetchOrderDetail(orderId)
  } catch {}
}

async function handleFilterChange(event) {
  try {
    await order.fetchOrders(event.target.value || null)
  } catch {}
}

async function cancelOrder(orderId) {
  if (!window.confirm('¿Seguro que deseas cancelar este pedido?')) {
    return
  }

  try {
    await order.changeStatus(orderId, 'cancelled')
  } catch {}
}
</script>

<template>
  <section class="dashboard">
    <div>
      <h1>Panel del cliente</h1>
      <p>Hola, {{ auth.user?.name }}. Crea pedidos y sigue su estado.</p>
    </div>

    <p v-if="order.error" class="alert alert--error">{{ order.error }}</p>

    <div class="dashboard-grid">
      <article class="card">
        <h2>Nuevo pedido</h2>
        <form @submit.prevent="handleCreateOrder">
          <div class="form-field">
            <label for="delivery-address">Dirección de entrega</label>
            <input id="delivery-address" v-model.trim="form.delivery_address" type="text" required />
          </div>

          <fieldset class="order-items">
            <legend>Ítems</legend>
            <div v-for="(item, index) in form.items" :key="index" class="order-item-row">
              <div class="form-field">
                <label :for="`item-name-${index}`">Producto</label>
                <input :id="`item-name-${index}`" v-model.trim="item.name" type="text" required />
              </div>
              <div class="form-field">
                <label :for="`item-quantity-${index}`">Cantidad</label>
                <input
                  :id="`item-quantity-${index}`"
                  v-model.number="item.quantity"
                  type="number"
                  :min="MIN_ITEM_QUANTITY"
                  step="1"
                  required
                />
              </div>
              <div class="form-field">
                <label :for="`item-price-${index}`">Precio unitario</label>
                <input
                  :id="`item-price-${index}`"
                  v-model.number="item.unit_price"
                  type="number"
                  :min="MIN_UNIT_PRICE"
                  step="0.01"
                  required
                />
              </div>
              <button
                type="button"
                class="btn btn--ghost"
                :disabled="form.items.length === 1"
                @click="removeItem(index)"
              >
                Quitar
              </button>
            </div>
            <button type="button" class="btn btn--ghost" @click="addItem">Agregar ítem</button>
          </fieldset>

          <div class="form-field">
            <label for="order-notes">Notas (opcional)</label>
            <textarea id="order-notes" v-model.trim="form.notes" rows="2"></textarea>
          </div>

          <p class="order-total">
            Total estimado: <strong>{{ formatAmount(estimatedTotal) }}</strong>
          </p>

          <button type="submit" class="btn btn--primary btn--block" :disabled="order.loading">
            {{ order.loading ? 'Enviando…' : 'Crear pedido' }}
          </button>
        </form>
      </article>

      <article class="card">
        <div class="orders-header">
          <h2>Mis pedidos</h2>
          <div class="form-field form-field--inline">
            <label for="client-status-filter">Estado</label>
            <select
              id="client-status-filter"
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
        <p v-if="!order.loading && !order.hasOrders" class="muted">
          No tienes pedidos para este filtro.
        </p>

        <ul v-if="order.hasOrders" class="order-list">
          <li v-for="item in order.orders" :key="item.id" class="order-card">
            <div class="order-card__header">
              <span class="order-card__title">Pedido #{{ item.id }}</span>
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
                v-if="item.status === 'pending'"
                type="button"
                class="btn btn--danger"
                :disabled="order.loading"
                @click="cancelOrder(item.id)"
              >
                Cancelar pedido
              </button>
            </div>
          </li>
        </ul>
      </article>
    </div>

    <OrderDetailPanel
      v-if="order.selectedOrder"
      :order="order.selectedOrder"
      @close="order.clearSelectedOrder()"
    />
  </section>
</template>
