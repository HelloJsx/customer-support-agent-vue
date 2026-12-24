<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import ToastHost from '@/components/ToastHost.vue'
import { disconnect, sessionState } from '@/lib/session'
import { toast } from '@/lib/toast'

const router = useRouter()

function handleUnauthorized(): void {
  if (!sessionState.current) return
  disconnect()
  toast.error('登录凭证已失效', '请重新选择身份或填写有效的 API Key。')
  if (router.currentRoute.value.path !== '/login') {
    void router.replace({ path: '/login', query: { reason: 'expired' } })
  }
}

onMounted(() => window.addEventListener('nimbus:unauthorized', handleUnauthorized))
onBeforeUnmount(() => window.removeEventListener('nimbus:unauthorized', handleUnauthorized))
</script>

<template>
  <RouterView />
  <ToastHost />
</template>
