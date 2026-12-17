import { watch } from 'vue'
import { setApiSession } from './services/api'
import { useAuthStore } from './stores/authStore'
import { useOrderStore } from './stores/orderStore'

const MS_PER_SECOND = 1000

// El navegador solo anticipa el cierre. La API verifica la firma y los permisos.
function remainingTime(token) {
  try {
    const [, payload] = token.split('.')
    const { exp } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    return Number.isInteger(exp) ? exp * MS_PER_SECOND - Date.now() : 0
  } catch {
    return 0
  }
}

export function monitorSession(router) {
  const auth = useAuthStore()
  const orders = useOrderStore()
  setApiSession(auth)

  return watch(() => auth.token, (token, previous, onCleanup) => {
    if (token) {
      const delay = remainingTime(token)
      if (!auth.user || delay <= 0) {
        auth.logout()
        return
      }
      const timeout = setTimeout(() => auth.logout(), delay)
      onCleanup(() => clearTimeout(timeout))
    }

    if (previous) {
      orders.$reset()
      if (!token && router.currentRoute.value.meta.requiresAuth) {
        router.replace({ name: 'login' })
      }
    }
  }, { immediate: true, flush: 'sync' })
}
