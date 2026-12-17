import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import OrderDetailPanel from '../src/components/OrderDetailPanel.vue'
import { formatAmount, formatDate } from '../src/utils/orders'

const order = {
  id: 7, status: 'on_the_way', delivery_address: 'Av. Arce', notes: 'Piso 3',
  created_at: '2026-12-14 15:00:00', updated_at: '2026-12-14 15:10:00',
  items: [{ name: 'Pan', quantity: 2, unit_price: 3.5 }], total_amount: 7
}

const render = (changes = {}) => mount(OrderDetailPanel, {
  props: { order: { ...order, ...changes } }
})

it('muestra el pedido, el estado, las fechas, el subtotal y el total', () => {
  const panel = render()
  expect(panel.get('[role=dialog]').attributes('aria-label')).toBe('Detalle del pedido 7')
  expect(panel.get('h2').text()).toBe('Pedido #7')
  expect(panel.get('.status-badge').text()).toBe('En camino')
  expect(panel.findAll('dd').map(cell => cell.text())).toEqual([
    order.delivery_address, order.notes, formatDate(order.created_at), formatDate(order.updated_at)
  ])
  expect(panel.findAll('td').map(cell => cell.text())).toEqual(['Pan', '2', formatAmount(3.5), formatAmount(7)])
  expect(panel.get('.order-detail__total').text()).toBe(`Total: ${formatAmount(7)}`)
})

it('omite las notas ausentes y maneja fechas y filas vacías', () => {
  const panel = render({ notes: null, created_at: null, items: [] })
  expect(panel.text()).not.toContain('Notas')
  expect(panel.text()).toContain('—')
  expect(panel.findAll('tbody tr')).toHaveLength(0)
})

it('SE-03 escapa las entradas del usuario sin insertar HTML', () => {
  const address = '<script>alert(1)</script>'
  const notes = '<img src=x onerror=alert(1)>'
  const name = '<b>Pan</b>'
  const panel = render({ delivery_address: address, notes, items: [{ ...order.items[0], name }] })
  for (const text of [address, notes, name]) expect(panel.text()).toContain(text)
  expect(panel.find('script, img, b').exists()).toBe(false)
})

it('emite close al pulsar el botón o el fondo y conserva el diálogo al pulsar dentro', async () => {
  const panel = render()
  await panel.get('h2').trigger('click')
  expect(panel.emitted('close')).toBeUndefined()
  await panel.get('button').trigger('click')
  await panel.get('.modal-backdrop').trigger('click')
  expect(panel.emitted('close')).toHaveLength(2)
})
