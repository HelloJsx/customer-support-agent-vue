<script setup lang="ts">
import { AlertTriangle, CheckCircle2, Info, X } from '@lucide/vue'
import { dismissToast, toasts, type ToastTone } from '@/lib/toast'

const icons: Record<ToastTone, typeof Info> = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
}
</script>

<template>
  <Teleport to="body">
    <div class="toast-host" aria-live="polite">
      <TransitionGroup name="toast">
        <div
          v-for="item in toasts"
          :key="item.id"
          class="toast"
          :class="`toast-${item.tone}`"
          role="status"
        >
          <span class="toast-icon">
            <component :is="icons[item.tone]" />
          </span>
          <div class="toast-copy">
            <p class="toast-title">{{ item.title }}</p>
            <p v-if="item.detail" class="toast-detail">{{ item.detail }}</p>
          </div>
          <button
            type="button"
            class="toast-close"
            aria-label="关闭提示"
            @click="dismissToast(item.id)"
          >
            <X />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
