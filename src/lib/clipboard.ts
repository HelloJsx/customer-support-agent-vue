import { onBeforeUnmount, ref } from 'vue'
import { toast } from '@/lib/toast'

const RESET_DELAY = 1800
const PREVIEW_MAX = 32

type CopyOptions<T> = { title?: string } & (T extends boolean ? { mark?: T } : { mark: T })

/**
 * 剪贴板复制的通用反馈：写入剪贴板 → toast 提示 → “已复制”标记 1.8s 后自动清除。
 * 工单详情（按字段标记）、会话档案、订单查询三处共用，避免各自维护 timer。
 */
export function useCopyFeedback<T = boolean>() {
  const copied = ref<T | null>(null)
  let timer: number | undefined

  onBeforeUnmount(() => {
    if (timer) window.clearTimeout(timer)
  })

  async function copy(text: string, options?: CopyOptions<T>): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      toast.error('复制失败', '请手动选中文本后复制。')
      return false
    }
    copied.value = (options?.mark ?? true) as T
    if (timer) window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      copied.value = null
    }, RESET_DELAY)
    toast.success(options?.title || '已复制', preview(text))
    return true
  }

  return { copied, copy }
}

/** 长 ID（如会话 ID）不适合整段塞进 toast，截断展示。 */
function preview(text: string): string {
  return text.length > PREVIEW_MAX ? `${text.slice(0, PREVIEW_MAX)}…` : text
}
