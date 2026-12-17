import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, expect, it, vi } from 'vitest'
import { routes } from '../src/router'
import RegisterView from '../src/views/RegisterView.vue'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

it('SE-02 registra al cliente sin ofrecer ni enviar un rol privilegiado', async () => {
  const data = { name: 'Ana', email: 'ana@example.com', password: 'Password123!' }
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push('/register')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ user: { role: 'client', id: 1 }, token: 'fixture' })
  }))
  const view = mount(RegisterView, { global: { plugins: [createPinia(), router] } })
  expect(view.find('select, #role').exists()).toBe(false)
  expect(view.text()).not.toMatch(/operador/i)
  for (const [id, value] of Object.entries(data)) await view.get(`#${id}`).setValue(value)
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(data)
  expect(router.currentRoute.value.name).toBe('client')
  view.unmount()
})
