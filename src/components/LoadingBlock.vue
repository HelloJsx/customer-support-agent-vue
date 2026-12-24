<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue'

withDefaults(defineProps<{ label?: string }>(), { label: '正在加载…' })
</script>

<template>
  <div class="loading-block" role="status">
    <LoaderCircle />
    <span>{{ label }}</span>
  </div>
</template>
