import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import OrderStatusBadge from '../src/components/OrderStatusBadge.vue'

it.each([
  ['pending', 'Pendiente'],
  ['confirmed', 'Confirmado'],
  ['on_the_way', 'En camino'],
  ['delivered', 'Entregado'],
  ['rejected', 'Rechazado'],
  ['cancelled', 'Cancelado']
])('muestra la etiqueta y la clase para %s', (status, label) => {
  const badge = mount(OrderStatusBadge, { props: { status } })
  expect(badge.text()).toBe(label)
  expect(badge.classes()).toContain(`status-badge--${status}`)
})

it('SE-03 muestra un estado desconocido como texto al actualizar la prop', async () => {
  const badge = mount(OrderStatusBadge, { props: { status: 'pending' } })
  const status = '<script>alert(1)</script>'
  await badge.setProps({ status })
  expect(badge.text()).toBe(status)
  expect(badge.find('script').exists()).toBe(false)
  expect(badge.classes()).not.toContain('status-badge--pending')
})
