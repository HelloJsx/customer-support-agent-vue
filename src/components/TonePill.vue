<script setup lang="ts">
withDefaults(
  defineProps<{
    tone?: string
    dot?: boolean
    mono?: boolean
    small?: boolean
  }>(),
  { tone: 'slate', dot: false, mono: false, small: false },
)
</script>

<template>
  <span class="pill" :class="[`pill-${tone}`, { 'pill-mono': mono, 'pill-sm': small }]">
    <i v-if="dot" class="pill-dot" aria-hidden="true" />
    <slot />
  </span>
</template>
