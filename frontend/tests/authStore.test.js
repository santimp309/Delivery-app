import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as authService from '../src/services/authService'
import { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../src/services/api'
import { useAuthStore } from '../src/stores/authStore'

vi.mock('../src/services/authService')

const CLIENT_USER = { id: 1, name: 'Ana Pérez', email: 'ana@example.com', role: 'client' }
const OPERATOR_USER = { id: 2, name: 'Omar Rojas', email: 'omar@example.com', role: 'operator' }
const MOCK_TOKEN = 'jwt-token-123'

describe('authStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.resetAllMocks()
  })

  it('inicia sin sesión cuando localStorage está vacío', () => {
    const auth = useAuthStore()

    expect(auth.user).toBeNull()
    expect(auth.token).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.isClient).toBe(false)
    expect(auth.isOperator).toBe(false)
  })

  it('login guarda la sesión en el estado y en localStorage', async () => {
    authService.login.mockResolvedValue({ user: CLIENT_USER, token: MOCK_TOKEN })
    const auth = useAuthStore()

    await auth.login('ana@example.com', 'Password123!')

    expect(authService.login).toHaveBeenCalledWith('ana@example.com', 'Password123!')
    expect(auth.user).toEqual(CLIENT_USER)
    expect(auth.token).toBe(MOCK_TOKEN)
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.isClient).toBe(true)
    expect(auth.homeRouteName).toBe('client')
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe(MOCK_TOKEN)
    expect(JSON.parse(localStorage.getItem(USER_STORAGE_KEY))).toEqual(CLIENT_USER)
  })

  it('login propaga el error del backend y no autentica', async () => {
    authService.login.mockRejectedValue(new Error('Credenciales incorrectas'))
    const auth = useAuthStore()

    await expect(auth.login('ana@example.com', 'mala')).rejects.toThrow('Credenciales incorrectas')

    expect(auth.isAuthenticated).toBe(false)
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('register autentica al cliente y apunta a su panel', async () => {
    authService.register.mockResolvedValue({ user: CLIENT_USER, token: MOCK_TOKEN })
    const auth = useAuthStore()
    const payload = { name: CLIENT_USER.name, email: CLIENT_USER.email, password: 'Password123!' }

    await auth.register(payload)

    expect(authService.register).toHaveBeenCalledWith(payload)
    expect(auth.user).toEqual(CLIENT_USER)
    expect(auth.isClient).toBe(true)
    expect(auth.homeRouteName).toBe('client')
  })

  it('login de un operador aprovisionado apunta a su panel', async () => {
    authService.login.mockResolvedValue({ user: OPERATOR_USER, token: MOCK_TOKEN })
    const auth = useAuthStore()

    await auth.login(OPERATOR_USER.email, 'Password123!')

    expect(auth.user).toEqual(OPERATOR_USER)
    expect(auth.isOperator).toBe(true)
    expect(auth.homeRouteName).toBe('operator')
  })

  it('restaura la sesión desde localStorage en un store nuevo', async () => {
    authService.login.mockResolvedValue({ user: CLIENT_USER, token: MOCK_TOKEN })
    await useAuthStore().login('ana@example.com', 'Password123!')

    setActivePinia(createPinia())
    const restored = useAuthStore()

    expect(restored.user).toEqual(CLIENT_USER)
    expect(restored.token).toBe(MOCK_TOKEN)
    expect(restored.isAuthenticated).toBe(true)
  })

  it('ignora un usuario corrupto guardado en localStorage', () => {
    localStorage.setItem(USER_STORAGE_KEY, '{json-invalido')
    localStorage.setItem(TOKEN_STORAGE_KEY, MOCK_TOKEN)

    const auth = useAuthStore()

    expect(auth.user).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
  })

  it('logout limpia el estado y localStorage', async () => {
    authService.login.mockResolvedValue({ user: CLIENT_USER, token: MOCK_TOKEN })
    const auth = useAuthStore()
    await auth.login('ana@example.com', 'Password123!')

    auth.logout()

    expect(auth.user).toBeNull()
    expect(auth.token).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(USER_STORAGE_KEY)).toBeNull()
  })
})
