export const TOKEN_STORAGE_KEY = 'delivery.token'
export const USER_STORAGE_KEY = 'delivery.user'

const API_BASE = import.meta.env.VITE_API_URL || '/api'
const FALLBACK_ERROR_MESSAGE = 'Error inesperado del servidor'

async function request(path, { method = 'GET', body, requiresAuth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  const token = localStorage.getItem(TOKEN_STORAGE_KEY)

  if (requiresAuth && token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  })

  const data = await response.json().catch(() => ({}))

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
