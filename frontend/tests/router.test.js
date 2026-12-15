import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createAuthGuard, routes } from '../src/router'
import { useAuthStore } from '../src/stores/authStore'

const CLIENT_USER = { id: 1, name: 'Ana Pérez', email: 'ana@example.com', role: 'client' }
const OPERATOR_USER = { id: 2, name: 'Omar Rojas', email: 'omar@example.com', role: 'operator' }
const MOCK_TOKEN = 'jwt-token-123'

function createTestRouter() {
  const router = createRouter({ history: createMemoryHistory(), routes })
  router.beforeEach(createAuthGuard())
  return router
}

describe('guards de navegación', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('redirige a /login con redirect cuando no hay sesión', async () => {
    const router = createTestRouter()

    await router.push('/client')

    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/client')
  })

  it('permite al cliente entrar a /client', async () => {
    useAuthStore().setSession(CLIENT_USER, MOCK_TOKEN)
    const router = createTestRouter()

    await router.push('/client')

    expect(router.currentRoute.value.name).toBe('client')
  })

  it('permite al operador entrar a /operator', async () => {
    useAuthStore().setSession(OPERATOR_USER, MOCK_TOKEN)
    const router = createTestRouter()

    await router.push('/operator')

    expect(router.currentRoute.value.name).toBe('operator')
  })

  it('redirige al cliente que intenta entrar a /operator hacia /client', async () => {
    useAuthStore().setSession(CLIENT_USER, MOCK_TOKEN)
    const router = createTestRouter()

    await router.push('/operator')

    expect(router.currentRoute.value.name).toBe('client')
  })

  it('redirige al operador que intenta entrar a /client hacia /operator', async () => {
    useAuthStore().setSession(OPERATOR_USER, MOCK_TOKEN)
    const router = createTestRouter()

    await router.push('/client')

    expect(router.currentRoute.value.name).toBe('operator')
  })

  it('expulsa a un usuario autenticado de /login hacia su panel', async () => {
    useAuthStore().setSession(OPERATOR_USER, MOCK_TOKEN)
    const router = createTestRouter()

    await router.push('/login')

    expect(router.currentRoute.value.name).toBe('operator')
  })

  it('permite /register sin sesión', async () => {
    const router = createTestRouter()

    await router.push('/register')

    expect(router.currentRoute.value.name).toBe('register')
  })

  it('conserva la ruta privada solicitada en el query redirect', async () => {
    const router = createTestRouter()

    await router.push('/operator')

    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/operator')
  })
})
