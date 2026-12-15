<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from './stores/authStore'

const auth = useAuthStore()
const router = useRouter()

function handleLogout() {
  auth.logout()
  router.push({ name: 'login' })
}
</script>

<template>
  <header class="app-header">
    <RouterLink
      class="app-header__brand"
      :to="auth.isAuthenticated ? { name: auth.homeRouteName } : { name: 'login' }"
    >
      DeliveryApp
    </RouterLink>
    <div v-if="auth.isAuthenticated" class="app-header__session">
      <span>{{ auth.user.name }}</span>
      <span class="role-badge">{{ auth.user.role }}</span>
      <button type="button" class="btn btn--ghost" @click="handleLogout">Cerrar sesión</button>
    </div>
  </header>
  <main class="app-main">
    <RouterView />
  </main>
</template>
