import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as orderService from '../src/services/orderService'
import { useOrderStore } from '../src/stores/orderStore'

vi.mock('../src/services/orderService')

const PENDING_ORDER = {
  id: 10,
  user_id: 1,
  delivery_address: 'Av. Arce 2140, La Paz',
  total_amount: 85,
  status: 'pending',
  created_at: '2026-12-14T15:00:00.000Z'
}

const CONFIRMED_ORDER = { ...PENDING_ORDER, status: 'confirmed' }

const ORDER_DETAIL = {
  ...PENDING_ORDER,
  notes: 'Tocar el timbre 2B',
  items: [
    { name: 'Hamburguesa Clásica', quantity: 2, unit_price: 35 },
    { name: 'Papas Fritas', quantity: 1, unit_price: 15 }
  ],
  updated_at: '2026-12-14T15:00:00.000Z'
}

const CREATE_PAYLOAD = {
  delivery_address: 'Av. Arce 2140, La Paz',
  notes: '',
  items: [{ name: 'Hamburguesa Clásica', quantity: 2, unit_price: 35 }]
}

describe('orderStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('inicia con el estado vacío', () => {
    const order = useOrderStore()

    expect(order.orders).toEqual([])
    expect(order.selectedOrder).toBeNull()
    expect(order.statusFilter).toBeNull()
    expect(order.loading).toBe(false)
    expect(order.error).toBeNull()
  })

  it('fetchOrders sin filtro carga la lista', async () => {
    orderService.fetchOrders.mockResolvedValue({ orders: [PENDING_ORDER, CONFIRMED_ORDER] })
    const order = useOrderStore()

    await order.fetchOrders()

    expect(orderService.fetchOrders).toHaveBeenCalledWith(null)
    expect(order.orders).toEqual([PENDING_ORDER, CONFIRMED_ORDER])
    expect(order.loading).toBe(false)
  })

  it('fetchOrders con filtro lo guarda y lo envía al servicio', async () => {
    orderService.fetchOrders.mockResolvedValue({ orders: [PENDING_ORDER] })
    const order = useOrderStore()

    await order.fetchOrders('pending')

    expect(orderService.fetchOrders).toHaveBeenCalledWith('pending')
    expect(order.statusFilter).toBe('pending')
  })

  it('fetchOrders guarda el error y conserva la lista previa', async () => {
    orderService.fetchOrders.mockResolvedValueOnce({ orders: [PENDING_ORDER] })
    orderService.fetchOrders.mockRejectedValueOnce(new Error('Token inválido'))
    const order = useOrderStore()
    await order.fetchOrders()

    await expect(order.fetchOrders()).rejects.toThrow('Token inválido')

    expect(order.error).toBe('Token inválido')
    expect(order.loading).toBe(false)
    expect(order.orders).toEqual([PENDING_ORDER])
  })

  it('fetchOrderDetail guarda el pedido seleccionado', async () => {
    orderService.fetchOrderById.mockResolvedValue(ORDER_DETAIL)
    const order = useOrderStore()

    await order.fetchOrderDetail(10)

    expect(orderService.fetchOrderById).toHaveBeenCalledWith(10)
    expect(order.selectedOrder).toEqual(ORDER_DETAIL)
  })

  it('fetchOrderDetail no selecciona nada si falla', async () => {
    orderService.fetchOrderById.mockRejectedValue(new Error('Pedido no encontrado'))
    const order = useOrderStore()

    await expect(order.fetchOrderDetail(99)).rejects.toThrow('Pedido no encontrado')

    expect(order.selectedOrder).toBeNull()
    expect(order.error).toBe('Pedido no encontrado')
  })

  it('createOrder envía el payload e inserta el pedido al inicio', async () => {
    orderService.createOrder.mockResolvedValue(PENDING_ORDER)
    const order = useOrderStore()
    order.orders = [CONFIRMED_ORDER]

    const created = await order.createOrder(CREATE_PAYLOAD)

    expect(orderService.createOrder).toHaveBeenCalledWith(CREATE_PAYLOAD)
    expect(order.orders).toEqual([PENDING_ORDER, CONFIRMED_ORDER])
    expect(created).toEqual(PENDING_ORDER)
  })

  it('createOrder no inserta el pedido si no coincide con el filtro activo', async () => {
    orderService.createOrder.mockResolvedValue(PENDING_ORDER)
    const order = useOrderStore()
    order.statusFilter = 'confirmed'

    await order.createOrder(CREATE_PAYLOAD)

    expect(order.orders).toEqual([])
  })

  it('createOrder guarda el error y deja la lista intacta', async () => {
    orderService.createOrder.mockRejectedValue(new Error('Datos inválidos'))
    const order = useOrderStore()
    order.orders = [CONFIRMED_ORDER]

    await expect(order.createOrder(CREATE_PAYLOAD)).rejects.toThrow('Datos inválidos')

    expect(order.error).toBe('Datos inválidos')
    expect(order.orders).toEqual([CONFIRMED_ORDER])
    expect(order.loading).toBe(false)
  })

  it('changeStatus actualiza la lista y el pedido seleccionado', async () => {
    orderService.updateOrderStatus.mockResolvedValue(CONFIRMED_ORDER)
    const order = useOrderStore()
    order.orders = [PENDING_ORDER]
    order.selectedOrder = PENDING_ORDER

    await order.changeStatus(10, 'confirmed')

    expect(orderService.updateOrderStatus).toHaveBeenCalledWith(10, 'confirmed')
    expect(order.orders).toEqual([CONFIRMED_ORDER])
    expect(order.selectedOrder).toEqual(CONFIRMED_ORDER)
  })

  it('changeStatus elimina el pedido si deja de coincidir con el filtro', async () => {
    const cancelled = { ...PENDING_ORDER, status: 'cancelled' }
    orderService.updateOrderStatus.mockResolvedValue(cancelled)
    const order = useOrderStore()
    order.statusFilter = 'pending'
    order.orders = [PENDING_ORDER]

    await order.changeStatus(10, 'cancelled')

    expect(order.orders).toEqual([])
  })

  it('changeStatus guarda el error y no modifica la lista', async () => {
    orderService.updateOrderStatus.mockRejectedValue(new Error('Transición no permitida'))
    const order = useOrderStore()
    order.orders = [PENDING_ORDER]

    await expect(order.changeStatus(10, 'delivered')).rejects.toThrow('Transición no permitida')

    expect(order.error).toBe('Transición no permitida')
    expect(order.orders).toEqual([PENDING_ORDER])
    expect(order.loading).toBe(false)
  })

  it('clearSelectedOrder limpia el detalle', () => {
    const order = useOrderStore()
    order.selectedOrder = ORDER_DETAIL

    order.clearSelectedOrder()

    expect(order.selectedOrder).toBeNull()
  })
})
