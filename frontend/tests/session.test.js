import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { flushPromises } from '@vue/test-utils'
import { createAuthGuard, routes } from '../src/router'
import { monitorSession } from '../src/session'
import { useAuthStore } from '../src/stores/authStore'
import { useOrderStore } from '../src/stores/orderStore'
import { api, TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../src/services/api'
import { login } from '../src/services/authService'

const client = { id: 1, name: 'Ana', role: 'client' }
const msPerSecond = 1000
const tokenFor = seconds => {
  const exp = Math.floor(Date.now() / msPerSecond) + seconds
  return `header.${btoa(JSON.stringify({ exp }))}.signature`
}

describe('SE-01 sesión del navegador', () => {
  let auth, router, stop

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    setActivePinia(createPinia())
    localStorage.clear()
    auth = useAuthStore()
    router = createRouter({ history: createMemoryHistory(), routes })
    router.beforeEach(createAuthGuard())
    stop = monitorSession(router)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false, status: 401, json: async () => ({ error: 'Acceso denegado' })
    }))
  })

  afterEach(() => {
    stop()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('expira sin otra petición y limpia pedidos, sesión y navegación', async () => {
    auth.setSession(client, tokenFor(15))
    await router.push('/client')
    const orders = useOrderStore()
    orders.orders = [{ id: 10 }]
    orders.selectedOrder = orders.orders[0]
    vi.advanceTimersByTime(15 * msPerSecond)
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('login')
    expect(auth.isAuthenticated).toBe(false)
    expect(orders.orders).toEqual([])
    expect(orders.selectedOrder).toBeNull()
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(USER_STORAGE_KEY)).toBeNull()
  })

  it('descarta el JWT vencido al restaurar la sesión antes de entrar al panel', async () => {
    stop()
    auth.setSession(client, tokenFor(-1))
    setActivePinia(createPinia())
    stop = monitorSession(router)
    await router.push('/client')
    expect(router.currentRoute.value.name).toBe('login')
    expect(useAuthStore().token).toBeNull()
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('envía el bearer y cierra la sesión tras un 401 protegido', async () => {
    const token = tokenFor(60)
    auth.setSession(client, token)
    await router.push('/client')
    await expect(api.get('/orders')).rejects.toMatchObject({ status: 401 })
    await flushPromises()

    expect(fetch.mock.calls[0][1].headers.Authorization).toBe(`Bearer ${token}`)
    expect(auth.token).toBeNull()
    expect(router.currentRoute.value.name).toBe('login')
  })

  it('un 401 de login no adjunta el bearer ni cierra otra sesión', async () => {
    const token = tokenFor(60)
    auth.setSession(client, token)
    await expect(login('ana@example.com', 'incorrecta')).rejects.toMatchObject({ status: 401 })
    expect(fetch.mock.calls[0][1].headers).not.toHaveProperty('Authorization')
    expect(auth.token).toBe(token)
  })

  it('descarta respuestas de la cuenta anterior sin cerrar la nueva', async () => {
    auth.setSession(client, tokenFor(10))
    const pending = api.get('/orders')
    const nextToken = tokenFor(60)
    auth.setSession({ ...client, id: 2 }, nextToken)
    await expect(pending).rejects.toThrow('sesión cambió')
    vi.advanceTimersByTime(10 * msPerSecond)
    expect(auth.token).toBe(nextToken)
  })
})
