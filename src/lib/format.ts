import type {
  ApprovalActionType,
  ApprovalStatus,
  Intent,
  MessageRole,
  OrderStatus,
  TicketPriority,
  TicketStatus,
} from '@/types/api'
export const TICKET_STATUSES: TicketStatus[] = [
  'PENDING',
  'IN_PROGRESS',
  'WAITING_APPROVAL',
  'ESCALATED',
  'RESOLVED',
  'CLOSED',
]

export const TICKET_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  PENDING: ['IN_PROGRESS', 'WAITING_APPROVAL', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['WAITING_APPROVAL', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  WAITING_APPROVAL: ['IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  ESCALATED: ['IN_PROGRESS', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED'],
  CLOSED: [],
}

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  PENDING: '待处理',
  IN_PROGRESS: '处理中',
  WAITING_APPROVAL: '待审批',
  ESCALATED: '已升级',
  RESOLVED: '已解决',
  CLOSED: '已关闭',
}

export const TICKET_STATUS_HINTS: Record<TicketStatus, string> = {
  PENDING: '已创建，等待客服或 Agent 接手',
  IN_PROGRESS: '正在跟进处理',
  WAITING_APPROVAL: '触及敏感操作，等待管理员审批',
  ESCALATED: '需要主管或高级客服介入',
  RESOLVED: '已有处理结果，等待归档关闭',
  CLOSED: '终态，不可再流转',
}

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  LOW: '低',
  NORMAL: '普通',
  HIGH: '高',
  URGENT: '紧急',
}

export const INTENT_LABELS: Record<Intent, string> = {
  KNOWLEDGE: '知识问答',
  ORDER: '订单物流',
  REFUND: '退款售后',
  ESCALATION: '人工升级',
  UNKNOWN: '未识别',
}

export const INTENT_OPTIONS: Intent[] = ['UNKNOWN', 'KNOWLEDGE', 'ORDER', 'REFUND', 'ESCALATION']

export const PRIORITY_OPTIONS: TicketPriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT']

export const MESSAGE_ROLE_LABELS: Record<MessageRole, string> = {
  USER: '客户',
  ASSISTANT: 'AI 助手',
  HUMAN_AGENT: '人工客服',
  SYSTEM: '系统',
}

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  PENDING: '待审批',
  APPROVED: '已通过',
  REJECTED: '已驳回',
  CANCELLED: '已取消',
}

export const APPROVAL_STATUS_TONES: Record<ApprovalStatus, string> = {
  PENDING: 'violet',
  APPROVED: 'teal',
  REJECTED: 'red',
  CANCELLED: 'slate',
}

export function approvalStatusTone(status: ApprovalStatus): string {
  return APPROVAL_STATUS_TONES[status] ?? 'slate'
}

export const APPROVAL_ACTION_LABELS: Record<ApprovalActionType, string> = {
  REFUND: '退款审批',
  ORDER_UPDATE: '订单修改',
  DATA_DELETION: '数据删除',
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PAID: '已支付',
  SHIPPED: '运输中',
  DELIVERED: '已签收',
  CANCELLED: '已取消',
  REFUNDING: '退款处理中',
  PARTIALLY_REFUNDED: '部分退款',
  REFUNDED: '已退款',
}

export const ORDER_STATUS_EVENTS: Record<OrderStatus, string> = {
  PAID: '商家已接单，正在备货',
  SHIPPED: '包裹已揽收，运输中',
  DELIVERED: '包裹已签收',
  CANCELLED: '订单已取消',
  REFUNDING: '退款处理中',
  PARTIALLY_REFUNDED: '订单已完成部分退款',
  REFUNDED: '订单已全额退款',
}

export const AGENT_LABELS: Record<string, string> = {
  SUPERVISOR: '调度 Supervisor',
  KNOWLEDGE: '知识 Agent',
  ORDER: '订单 Agent',
  REFUND: '退款 Agent',
  REVIEWER: '质检 Reviewer',
  ESCALATION: '升级 Agent',
  UNKNOWN: '未识别 Agent',
  HUMAN: '人工操作',
}

export const TRACE_ACTION_LABELS: Record<string, string> = {
  classify_intent: '意图分类',
  tool_call: '工具调用',
  draft_answer: '生成答复',
  review_answer: '质检复核',
  human_takeover: '人工接管',
  human_reply: '人工回复',
  human_release: '交还 AI',
  status_change: '状态流转',
  manual_create: '手动建单',
  parallel_agent: '并行 Agent',
}

export function labelOf<T extends string>(map: Record<T, string>, key: T | string | undefined | null): string {
  if (!key) return '—'
  return (map as Record<string, string>)[key] ?? key
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function formatFullDateTime(iso?: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${formatDateTime(iso)}:${pad(date.getSeconds())}`
}

export function formatTime(iso?: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function formatRelative(iso?: string | null, now = Date.now()): string {
  if (!iso) return '—'
  const timestamp = new Date(iso).getTime()
  if (Number.isNaN(timestamp)) return iso
  const diff = Math.max(0, now - timestamp)
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return '刚刚'
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`
  if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`
  return formatDateTime(iso)
}

export function formatDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function formatDateTimeInput(date: Date): string {
  return `${formatDateInput(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value)
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return '0'
  if (Math.abs(value) >= 100_000_000) {
    return `${trimZero((value / 100_000_000).toFixed(1))}亿`
  }
  if (Math.abs(value) >= 10_000) {
    return `${trimZero((value / 10_000).toFixed(1))}万`
  }
  return formatNumber(value)
}

export function formatMoney(amount: number, currency = 'CNY'): string {
  try {
    return new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency: currency || 'CNY',
      minimumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${currency || 'CNY'} ${amount.toFixed(2)}`
  }
}

export function formatPercent(ratio: number, digits = 1): string {
  if (!Number.isFinite(ratio)) return '—'
  return `${(ratio * 100).toFixed(digits)}%`
}

export function formatCost(value: number): string {
  if (!Number.isFinite(value)) return '0.000000'
  return value.toFixed(6)
}

export function parsePayload(payload?: string | null): Record<string, unknown> | unknown[] | null {
  if (!payload) return null
  try {
    const parsed = JSON.parse(payload)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown> | unknown[]) : null
  } catch {
    return null
  }
}

export function payloadEntries(payload?: string | null): Array<{ key: string; value: string }> {
  const parsed = parsePayload(payload)
  if (!parsed || Array.isArray(parsed)) return []
  return Object.entries(parsed).map(([key, value]) => ({
    key,
    value: typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '—'),
  }))
}

export function shortId(id?: string): string {
  if (!id) return '—'
  return id.length > 12 ? `${id.slice(0, 8)}…` : id
}

export function initials(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  return trimmed.slice(0, 1).toUpperCase()
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function trimZero(value: string): string {
  return value.replace(/\.0$/, '')
}
