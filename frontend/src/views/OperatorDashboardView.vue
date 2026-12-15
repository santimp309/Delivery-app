<script setup>
import { useAuthStore } from '../stores/authStore'

const auth = useAuthStore()
</script>

<template>
  <section>
    <h1>Panel del operador</h1>
    <p>Hola, {{ auth.user?.name }}. Desde aquí revisarás y despacharás los pedidos del sistema.</p>
    <div class="dashboard-placeholder">
      <p>La bandeja de pedidos y las transiciones de estado llegarán en el Módulo 5.</p>
    </div>
  </section>
</template>
