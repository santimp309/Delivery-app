<script setup>
import { computed } from 'vue'
import { ORDER_STATUS_LABELS } from '../utils/orders'

const props = defineProps({
  status: { type: String, required: true }
})

const label = computed(() => ORDER_STATUS_LABELS[props.status] ?? props.status)
</script>

<template>
  <span class="status-badge" :class="`status-badge--${status}`">{{ label }}</span>
</template>
