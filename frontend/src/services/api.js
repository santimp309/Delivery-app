export const TOKEN_STORAGE_KEY = 'delivery.token'
export const USER_STORAGE_KEY = 'delivery.user'

const API_BASE = import.meta.env.VITE_API_URL || '/api'
const FALLBACK_ERROR_MESSAGE = 'Error inesperado del servidor'

const UNAUTHORIZED = 401
let session

export function setApiSession(value) {
  session = value
}

async function request(path, { method = 'GET', body, requiresAuth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  const token = requiresAuth ? session?.token : null

  if (requiresAuth && token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  })

  const data = await response.json().catch(() => ({}))

  if (requiresAuth && token !== session?.token) {
    throw new Error('La sesión cambió durante la solicitud')
  }
  if (requiresAuth && response.status === UNAUTHORIZED) {
    session?.logout()
  }

  if (!response.ok) {
    const error = new Error(data.error || FALLBACK_ERROR_MESSAGE)
    error.status = response.status
    throw error
  }

  return data
}

export const api = {
  get: (path) => request(path),
  post: (path, body, options = {}) => request(path, { method: 'POST', body, ...options }),
  patch: (path, body) => request(path, { method: 'PATCH', body })
}
