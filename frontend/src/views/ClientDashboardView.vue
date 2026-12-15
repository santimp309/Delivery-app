<script setup>
import { useAuthStore } from '../stores/authStore'

const auth = useAuthStore()
</script>

<template>
  <section>
    <h1>Panel del cliente</h1>
    <p>Hola, {{ auth.user?.name }}. Desde aquí gestionarás tus pedidos de delivery.</p>
    <div class="dashboard-placeholder">
      <p>La creación y el seguimiento de pedidos llegarán en el Módulo 5.</p>
    </div>
  </section>
</template>
