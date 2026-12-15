<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/authStore'

const MIN_PASSWORD_LENGTH = 8

const auth = useAuthStore()
const router = useRouter()

const form = reactive({ name: '', email: '', password: '', role: 'client' })
const errorMessage = ref('')
const isLoading = ref(false)

async function handleSubmit() {
  errorMessage.value = ''

  if (form.password.length < MIN_PASSWORD_LENGTH) {
    errorMessage.value = `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`
    return
  }

  isLoading.value = true

  try {
    await auth.register({ ...form })
    router.push({ name: auth.homeRouteName })
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <section class="auth-card">
    <h1>Crear cuenta</h1>
    <p class="auth-card__hint">Regístrate como cliente u operador.</p>
    <p v-if="errorMessage" class="alert alert--error">{{ errorMessage }}</p>
    <form @submit.prevent="handleSubmit">
      <div class="form-field">
        <label for="name">Nombre completo</label>
        <input id="name" v-model="form.name" type="text" autocomplete="name" required />
      </div>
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
          autocomplete="new-password"
          minlength="8"
          required
        />
        <span class="auth-card__hint">Mínimo 8 caracteres.</span>
      </div>
      <div class="form-field">
        <label for="role">Rol</label>
        <select id="role" v-model="form.role">
          <option value="client">Cliente</option>
          <option value="operator">Operador</option>
        </select>
      </div>
      <button type="submit" class="btn btn--primary btn--block" :disabled="isLoading">
        {{ isLoading ? 'Creando cuenta…' : 'Registrarme' }}
      </button>
    </form>
    <p class="auth-card__footer">
      ¿Ya tienes cuenta? <RouterLink to="/login">Inicia sesión</RouterLink>
    </p>
  </section>
</template>
