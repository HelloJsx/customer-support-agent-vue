import { sessionState } from '@/lib/session'
import type {
  Approval,
  ApprovalDecisionPayload,
  ApprovalQuery,
  CreateTicketPayload,
  EvaluationReport,
  KnowledgeSearchPayload,
  Logistics,
  Order,
  Page,
  ReindexResult,
  Ticket,
  TicketDetail,
  TicketMessage,
  TicketQuery,
  TicketStats,
  TicketTrace,
  UpdateTicketStatusPayload,
  UsageQuery,
  UsageSummary,
  Citation,
} from '@/types/api'

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '')

type QueryValue = string | number | boolean | undefined | null

export class ApiError extends Error {
  readonly status: number
  readonly code: number
  readonly traceId?: string

  constructor(message: string, status = 0, code = 0, traceId?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.traceId = traceId
  }
}

interface RequestOptions {
  method?: string
  body?: unknown
  query?: Record<string, QueryValue>
  signal?: AbortSignal
}

function buildQuery(query?: Record<string, QueryValue>): string {
  if (!query) return ''
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    params.set(key, String(value))
  }
  const serialized = params.toString()
  return serialized ? `?${serialized}` : ''
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const key = sessionState.current?.key
  if (key) headers['X-API-Key'] = key

  let body: string | undefined
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}${buildQuery(options.query)}`, {
      method: options.method || 'GET',
      headers,
      body,
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('无法连接后端服务，请检查网络或 API 地址配置', 0, 0)
  }

  const payload = (await response.json().catch(() => null)) as {
    code?: number
    message?: string
    data?: T
    traceId?: string
  } | null

  if (!response.ok) {
    const message = payload?.message || `请求失败（HTTP ${response.status}）`
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent('nimbus:unauthorized'))
    }
    throw new ApiError(message, response.status, payload?.code ?? response.status, payload?.traceId)
  }

  // HTTP 2xx 但业务码非 0：后端全局包装以 200 返回业务错误
  if (payload && payload.code !== 0) {
    throw new ApiError(
      payload.message || `请求失败（HTTP ${response.status}）`,
      response.status,
      payload.code,
      payload.traceId,
    )
  }

  // 2xx 且无 body（如 204，或无包装的 DELETE）：视为成功且无数据
  if (!payload) return undefined as T

  return payload.data as T
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return '发生未知错误'
}

function encode(value: string): string {
  return encodeURIComponent(value)
}

export const api = {
  // Tickets
  listTickets(query: TicketQuery = {}): Promise<Page<Ticket>> {
    return request<Page<Ticket>>('/tickets', { query: { ...query } })
  },
  getTicketStats(): Promise<TicketStats> {
    return request<TicketStats>('/tickets/stats')
  },
  getTicket(ticketNo: string): Promise<TicketDetail> {
    return request<TicketDetail>(`/tickets/${encode(ticketNo)}`)
  },
  createTicket(payload: CreateTicketPayload): Promise<Ticket> {
    return request<Ticket>('/tickets', { method: 'POST', body: payload })
  },
  updateTicketStatus(ticketNo: string, payload: UpdateTicketStatusPayload): Promise<Ticket> {
    return request<Ticket>(`/tickets/${encode(ticketNo)}/status`, { method: 'PATCH', body: payload })
  },
  getTicketTraces(ticketNo: string): Promise<TicketTrace[]> {
    return request<TicketTrace[]>(`/tickets/${encode(ticketNo)}/traces`)
  },
  takeoverTicket(ticketNo: string): Promise<Ticket> {
    return request<Ticket>(`/tickets/${encode(ticketNo)}/takeover`, { method: 'POST' })
  },
  replyTicket(ticketNo: string, content: string): Promise<TicketMessage> {
    return request<TicketMessage>(`/tickets/${encode(ticketNo)}/messages`, {
      method: 'POST',
      body: { content },
    })
  },
  releaseTicket(ticketNo: string): Promise<Ticket> {
    return request<Ticket>(`/tickets/${encode(ticketNo)}/release`, { method: 'POST' })
  },

  // Approvals
  listApprovals(query: ApprovalQuery = {}): Promise<Page<Approval>> {
    return request<Page<Approval>>('/approvals', { query: { ...query } })
  },
  getApproval(approvalNo: string): Promise<Approval> {
    return request<Approval>(`/approvals/${encode(approvalNo)}`)
  },
  decideApproval(approvalNo: string, payload: ApprovalDecisionPayload): Promise<Approval> {
    return request<Approval>(`/approvals/${encode(approvalNo)}/decision`, {
      method: 'POST',
      body: payload,
    })
  },

  // Conversations (admin-side history & memory management only)
  getConversationMessages(conversationId: string): Promise<TicketMessage[]> {
    return request<TicketMessage[]>(`/chat/${encode(conversationId)}/messages`)
  },
  clearConversationMemory(conversationId: string): Promise<void> {
    return request<void>(`/chat/${encode(conversationId)}/memory`, { method: 'DELETE' })
  },

  // Orders
  getCustomerOrders(customerNo: string): Promise<Order[]> {
    return request<Order[]>(`/customers/${encode(customerNo)}/orders`)
  },
  getOrder(orderNo: string, customerNo: string): Promise<Order> {
    return request<Order>(`/orders/${encode(orderNo)}`, { query: { customerNo } })
  },
  getOrderLogistics(orderNo: string, customerNo: string): Promise<Logistics> {
    return request<Logistics>(`/orders/${encode(orderNo)}/logistics`, { query: { customerNo } })
  },

  // Knowledge
  searchKnowledge(payload: KnowledgeSearchPayload): Promise<Citation[]> {
    return request<Citation[]>('/knowledge/search', { method: 'POST', body: payload })
  },
  reindexKnowledge(): Promise<ReindexResult> {
    return request<ReindexResult>('/knowledge/reindex', { method: 'POST' })
  },

  // Evaluation
  runEvaluation(): Promise<EvaluationReport> {
    return request<EvaluationReport>('/evaluation/run', { method: 'POST' })
  },

  // Usage
  getUsageSummary(query: UsageQuery = {}): Promise<UsageSummary> {
    return request<UsageSummary>('/usage/summary', { query: { ...query } })
  },
}
