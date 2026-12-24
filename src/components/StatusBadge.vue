<script setup lang="ts">
import { computed } from 'vue'
import TonePill from './TonePill.vue'
import type { TicketStatus } from '@/types/api'
import { TICKET_STATUS_HINTS, TICKET_STATUS_LABELS } from '@/lib/format'

const props = withDefaults(defineProps<{ status: TicketStatus; small?: boolean }>(), {
  small: false,
})

const toneMap: Record<TicketStatus, string> = {
  PENDING: 'amber',
  IN_PROGRESS: 'blue',
  WAITING_APPROVAL: 'violet',
  ESCALATED: 'red',
  RESOLVED: 'teal',
  CLOSED: 'slate',
}

const tone = computed(() => toneMap[props.status] ?? 'slate')
</script>

<template>
  <TonePill
    :tone="tone"
    dot
    :small="small"
    :title="`${status} · ${TICKET_STATUS_HINTS[status] ?? ''}`"
  >
    {{ TICKET_STATUS_LABELS[status] ?? status }}
  </TonePill>
</template>
