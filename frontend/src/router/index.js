import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/authStore'
import LoginView from '../views/LoginView.vue'
import RegisterView from '../views/RegisterView.vue'
import ClientDashboardView from '../views/ClientDashboardView.vue'
import OperatorDashboardView from '../views/OperatorDashboardView.vue'

export const routes = [
  { path: '/', redirect: '/login' },
  { path: '/login', name: 'login', component: LoginView, meta: { publicOnly: true } },
  { path: '/register', name: 'register', component: RegisterView, meta: { publicOnly: true } },
  {
    path: '/client',
    name: 'client',
    component: ClientDashboardView,
    meta: { requiresAuth: true, role: 'client' }
  },
  {
    path: '/operator',
    name: 'operator',
    component: OperatorDashboardView,
    meta: { requiresAuth: true, role: 'operator' }
  },
  { path: '/:pathMatch(.*)*', redirect: '/login' }
]

export function createAuthGuard() {
  return (to) => {
    const auth = useAuthStore()

    if (to.meta.requiresAuth && !auth.isAuthenticated) {
      return { name: 'login', query: { redirect: to.fullPath } }
    }

    if (to.meta.role && auth.user?.role !== to.meta.role) {
      return { name: auth.homeRouteName }
    }

    if (to.meta.publicOnly && auth.isAuthenticated) {
      return { name: auth.homeRouteName }
    }

    return true
  }
}

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach(createAuthGuard())

export default router
