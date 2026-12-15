import { defineStore } from 'pinia'
import * as authService from '../services/authService'
import { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../services/api'

const storage = {
  get(key) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value)
      return true
    } catch {
      return false
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key)
      return true
    } catch {
      return false
    }
  }
}

function readStoredUser() {
  try {
    return JSON.parse(storage.get(USER_STORAGE_KEY) || 'null')
  } catch {
    return null
  }
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: readStoredUser(),
    token: storage.get(TOKEN_STORAGE_KEY)
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.token && state.user),
    isClient: (state) => state.user?.role === 'client',
    isOperator: (state) => state.user?.role === 'operator',
    homeRouteName: (state) => (state.user?.role === 'operator' ? 'operator' : 'client')
  },
  actions: {
    setSession(user, token) {
      this.user = user
      this.token = token
      storage.set(USER_STORAGE_KEY, JSON.stringify(user))
      storage.set(TOKEN_STORAGE_KEY, token)
    },
    async login(email, password) {
      const { user, token } = await authService.login(email, password)
      this.setSession(user, token)
    },
    async register(payload) {
      const { user, token } = await authService.register(payload)
      this.setSession(user, token)
    },
    logout() {
      this.user = null
      this.token = null
      storage.remove(USER_STORAGE_KEY)
      storage.remove(TOKEN_STORAGE_KEY)
    }
  }
})
