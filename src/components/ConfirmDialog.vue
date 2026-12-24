<script setup lang="ts">
import { AlertTriangle, Info, LoaderCircle } from '@lucide/vue'
import ModalShell from './ModalShell.vue'

withDefaults(
  defineProps<{
    title: string
    message?: string
    confirmLabel?: string
    cancelLabel?: string
    tone?: 'danger' | 'primary'
    loading?: boolean
    icon?: 'warn' | 'info'
  }>(),
  {
    confirmLabel: '确认',
    cancelLabel: '取消',
    tone: 'primary',
    loading: false,
    icon: 'warn',
    message: '',
  },
)

const emit = defineEmits<{ confirm: []; cancel: [] }>()
</script>

<template>
  <ModalShell :title="title" size="sm" @close="emit('cancel')">
    <div class="confirm-body">
      <div class="confirm-icon" :class="`is-${tone}`">
        <component :is="icon === 'info' ? Info : AlertTriangle" :size="20" />
      </div>
      <div class="confirm-copy">
        <p v-if="message">{{ message }}</p>
        <slot />
      </div>
    </div>
    <template #footer>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="emit('cancel')">
        {{ cancelLabel }}
      </button>
      <button
        type="button"
        class="btn"
        :class="tone === 'danger' ? 'btn-danger' : 'btn-primary'"
        :disabled="loading"
        @click="emit('confirm')"
      >
        <LoaderCircle v-if="loading" class="spin" />
        {{ loading ? '处理中…' : confirmLabel }}
      </button>
    </template>
  </ModalShell>
</template>

<style scoped>
.confirm-body {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.confirm-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  flex: none;
}

.confirm-icon.is-primary {
  background: var(--signal-soft);
  color: var(--signal-ink);
}

.confirm-icon.is-danger {
  background: var(--red-soft);
  color: var(--red-ink);
}

.confirm-copy {
  padding-top: 2px;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--text-2);
  min-width: 0;
}

.confirm-copy :deep(p + p) {
  margin-top: 8px;
}
</style>
