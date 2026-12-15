<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/authStore'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const form = reactive({ email: '', password: '' })
const errorMessage = ref('')
const isLoading = ref(false)

async function handleSubmit() {
  errorMessage.value = ''
  isLoading.value = true

  try {
    await auth.login(form.email, form.password)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : null
    router.push(redirect || { name: auth.homeRouteName })
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <section class="auth-card">
    <h1>Iniciar sesión</h1>
    <p class="auth-card__hint">Accede con tu cuenta de cliente u operador.</p>
    <p v-if="errorMessage" class="alert alert--error">{{ errorMessage }}</p>
    <form @submit.prevent="handleSubmit">
      <div class="form-field">
        <label for="email">Correo electrónico</label>
        <input id="email" v-model="form.email" type="email" autocomplete="email" required />
      </div>
      <div class="form-field">
        <label for="password">Contraseña</label>
        <input
          id="password"
          v-model="form.password"
          type="password"
          autocomplete="current-password"
          required
        />
      </div>
      <button type="submit" class="btn btn--primary btn--block" :disabled="isLoading">
        {{ isLoading ? 'Ingresando…' : 'Ingresar' }}
      </button>
    </form>
    <p class="auth-card__footer">
      ¿No tienes cuenta? <RouterLink to="/register">Regístrate</RouterLink>
    </p>
  </section>
</template>
