<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: number
    variant?: 'ink' | 'paper'
  }>(),
  { size: 38, variant: 'ink' },
)
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 40 40"
    fill="none"
    aria-hidden="true"
    class="brand-mark"
  >
    <rect width="40" height="40" rx="11" :fill="variant === 'ink' ? '#0E2035' : '#F7FAFC'" />
    <rect
      v-if="variant === 'paper'"
      x="0.6"
      y="0.6"
      width="38.8"
      height="38.8"
      rx="10.4"
      stroke="rgba(255,255,255,.22)"
      stroke-width="1.2"
    />
    <g
      :stroke="variant === 'ink' ? '#9CC9FF' : '#234563'"
      stroke-width="1.5"
      stroke-linecap="round"
      opacity="0.72"
    >
      <path d="M6.5 26.5c4.6-8.2 13.2-13.7 22.5-13.1 3.8.3 6.4 1.3 8.8 3.2" />
      <path d="M5.2 31.8c6.4-9.4 17-15.7 28.7-13.8" />
      <path d="M8.2 21.1c4.5-5.6 11.4-9.4 19.3-9.4 3.1 0 5.7.6 8.2 1.9" />
    </g>
    <circle cx="26.2" cy="14.6" r="4.8" fill="#ED5B2B" />
    <circle cx="26.2" cy="14.6" r="1.9" fill="#FFF1EA" />
  </svg>
</template>
