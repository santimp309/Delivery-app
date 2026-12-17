<script setup>
import { useAuthStore } from './stores/authStore'

const auth = useAuthStore()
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
      <button type="button" class="btn btn--ghost" @click="auth.logout()">Cerrar sesión</button>
    </div>
  </header>
  <main class="app-main">
    <RouterView />
  </main>
</template>
