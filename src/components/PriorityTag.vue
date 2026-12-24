<script setup lang="ts">
import { computed } from 'vue'
import type { TicketPriority } from '@/types/api'
import { PRIORITY_LABELS } from '@/lib/format'

const props = defineProps<{ priority: TicketPriority }>()

const label = computed(() => PRIORITY_LABELS[props.priority] ?? props.priority)
</script>

<template>
  <span class="priority-tag" :class="`priority-${priority.toLowerCase()}`">
    <span class="priority-bars" aria-hidden="true"><i /><i /><i /></span>
    {{ label }}
  </span>
</template>

<style scoped>
.priority-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-2);
  white-space: nowrap;
}

.priority-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 11px;
}

.priority-bars i {
  width: 3px;
  border-radius: 1px;
  background: #b6c4d2;
}

.priority-bars i:nth-child(1) {
  height: 4px;
}
.priority-bars i:nth-child(2) {
  height: 7px;
}
.priority-bars i:nth-child(3) {
  height: 11px;
}

.priority-high {
  color: var(--amber-ink);
}
.priority-high .priority-bars i {
  background: #c9860c;
}
.priority-high .priority-bars i:nth-child(3) {
  background: #d9c6a5;
}

.priority-urgent {
  color: var(--red-ink);
  font-weight: 700;
}
.priority-urgent .priority-bars i {
  background: #dc3c3d;
}

.priority-low {
  color: var(--text-3);
}
</style>
