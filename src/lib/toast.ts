import { reactive } from 'vue'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastItem {
  id: number
  tone: ToastTone
  title: string
  detail?: string
}

let nextId = 1

export const toasts = reactive<ToastItem[]>([])

function push(tone: ToastTone, title: string, detail?: string, duration = tone === 'error' ? 6000 : 4000): void {
  const id = nextId++
  toasts.push({ id, tone, title, detail })
  if (toasts.length > 4) toasts.shift()
  window.setTimeout(() => dismissToast(id), duration)
}

export function dismissToast(id: number): void {
  const index = toasts.findIndex((item) => item.id === id)
  if (index >= 0) toasts.splice(index, 1)
}

export const toast = {
  success: (title: string, detail?: string) => push('success', title, detail),
  error: (title: string, detail?: string) => push('error', title, detail),
  info: (title: string, detail?: string) => push('info', title, detail),
}
