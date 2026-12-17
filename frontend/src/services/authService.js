import { api } from './api'

export function login(email, password) {
  return api.post('/auth/login', { email, password }, { requiresAuth: false })
}

export function register({ name, email, password }) {
  return api.post('/auth/register', { name, email, password }, { requiresAuth: false })
}
