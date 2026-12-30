import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type {
  Approval,
  ApprovalActionType,
  ApprovalStatus,
  Citation,
  EvaluationCase,
  EvaluationReport,
  Intent,
  KnowledgeSearchPayload,
  Logistics,
  Order,
  OrderStatus,
  Page,
  ReindexResult,
  Ticket,
  TicketDetail,
  TicketMessage,
  TicketPriority,
  TicketStats,
  TicketStatus,
  TicketTrace,
  UsageGroup,
  UsageSummary,
} from '../src/types/api'
import {
  API_CLIENTS,
  KNOWLEDGE_DOCS,
  KNOWLEDGE_SEGMENT_COUNT,
  SERVICE_CLIENTS,
  createApprovals,
  createEvaluationCases,
  createOrders,
  createTickets,
  createUsageRecords,
  type OrderRecord,
  type Principal,
  type TicketRecord,
  type UsageRecord,
} from './data.ts'

const TICKET_STATUSES: TicketStatus[] = [
  'PENDING',
  'IN_PROGRESS',
  'WAITING_APPROVAL',
  'RESOLVED',
  'ESCALATED',
  'CLOSED',
]

const TICKET_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  PENDING: ['IN_PROGRESS', 'WAITING_APPROVAL', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['WAITING_APPROVAL', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  WAITING_APPROVAL: ['IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  ESCALATED: ['IN_PROGRESS', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED'],
  CLOSED: [],
}

const APPROVAL_STATUSES: ApprovalStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']
const INTENTS: Intent[] = ['KNOWLEDGE', 'ORDER', 'REFUND', 'ESCALATION', 'UNKNOWN']
const PRIORITIES: TicketPriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT']
const ORDER_EVENTS: Record<OrderStatus, string> = {
  PAID: '商家已接单，正在备货',
  SHIPPED: '包裹已揽收，运输中',
  DELIVERED: '包裹已签收',
  CANCELLED: '订单已取消',
  REFUNDING: '退款处理中',
  PARTIALLY_REFUNDED: '订单已完成部分退款',
  REFUNDED: '订单已全额退款',
}

const INPUT_COST_PER_MILLION = 2.0
const OUTPUT_COST_PER_MILLION = 8.0

const STOP_TOKENS = new Set([
  '什么',
  '怎么',
  '怎样',
  '如何',
  '可以',
  '请问',
  '一下',
  '我的',
  '你们',
  '我们',
  '这个',
  '那个',
  '哪些',
  '哪个',
  '为什',
  '是不',
  '不是',
  '是否',
])

class HttpError extends Error {
  readonly status: number
  readonly code: number

  constructor(status: number, code: number, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

interface MockState {
  tickets: TicketRecord[]
  approvals: Approval[]
  orders: OrderRecord[]
  usage: UsageRecord[]
  clearedMemory: Map<string, string>
}

export function createMockState(): MockState {
  return {
    tickets: createTickets(),
    approvals: createApprovals(),
    orders: createOrders(),
    usage: createUsageRecords(),
    clearedMemory: new Map(),
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function traceId(): string {
  return randomUUID().replace(/-/g, '').slice(0, 16)
}

function sendJson(res: ServerResponse, status: number, payload: Record<string, unknown>): void {
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(body)
}

function sendOk(res: ServerResponse, data?: unknown, message = 'ok'): void {
  const payload: Record<string, unknown> = { code: 0, message }
  if (data !== undefined) payload.data = data
  payload.traceId = traceId()
  payload.timestamp = new Date().toISOString()
  sendJson(res, 200, payload)
}

function sendError(res: ServerResponse, status: number, code: number, message: string): void {
  sendJson(res, status, {
    code,
    message,
    traceId: traceId(),
    timestamp: new Date().toISOString(),
  })
}

function headerValue(req: IncomingMessage, name: string): string {
  const value = req.headers[name.toLowerCase()]
  if (Array.isArray(value)) return (value[0] || '').trim()
  return (value || '').trim()
}

function authenticate(req: IncomingMessage): Principal | null {
  const xApiKey = headerValue(req, 'x-api-key')
  if (xApiKey && API_CLIENTS[xApiKey]) return API_CLIENTS[xApiKey]
  const xServiceKey = headerValue(req, 'x-service-key')
  if (xServiceKey && SERVICE_CLIENTS[xServiceKey]) return SERVICE_CLIENTS[xServiceKey]
  const authorization = headerValue(req, 'authorization')
  if (authorization.toLowerCase().startsWith('bearer ')) {
    const token = authorization.slice(7).trim()
    if (token && API_CLIENTS[token]) return API_CLIENTS[token]
  }
  return null
}

function requireRoles(principal: Principal, roles: Principal['role'][]): void {
  if (!roles.includes(principal.role)) {
    throw new HttpError(403, 40300, '角色无权访问')
  }
}

function requireCustomerScope(principal: Principal, customerNo: string): void {
  if (principal.role === 'CUSTOMER' && principal.customerNo !== customerNo) {
    throw new HttpError(403, 40300, '越权访问其他客户数据')
  }
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  if (!chunks.length) return {}
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not an object')
    }
    return parsed as Record<string, unknown>
  } catch {
    throw new HttpError(400, 40001, '参数校验失败：请求体必须为 JSON 对象')
  }
}

function queryParam(url: URL, name: string): string | undefined {
  const value = url.searchParams.get(name)
  if (value === null) return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function intParam(
  url: URL,
  name: string,
  fallback: number,
  min: number,
  max?: number,
): number {
  const raw = url.searchParams.get(name)
  if (raw === null || raw.trim() === '') return fallback
  if (!/^-?\d+$/.test(raw.trim())) {
    throw new HttpError(400, 40001, `参数校验失败：${name} 必须为整数`)
  }
  const value = Number(raw.trim())
  if (!Number.isInteger(value) || value < min || (max !== undefined && value > max)) {
    throw new HttpError(400, 40001, `参数校验失败：${name} 超出允许范围`)
  }
  return value
}

function optionalString(
  body: Record<string, unknown>,
  field: string,
  maxLength: number,
): string | undefined {
  const value = body[field]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') {
    throw new HttpError(400, 40001, `参数校验失败：${field} 必须为字符串`)
  }
  if (value.length > maxLength) {
    throw new HttpError(400, 40001, `参数校验失败：${field} 长度不能超过 ${maxLength}`)
  }
  return value
}

function requiredString(
  body: Record<string, unknown>,
  field: string,
  maxLength: number,
): string {
  const value = optionalString(body, field, maxLength)
  const trimmed = value?.trim()
  if (!trimmed) {
    throw new HttpError(400, 40001, `参数校验失败：${field} 不能为空`)
  }
  return trimmed
}

function buildTicketsPage(
  state: MockState,
  url: URL,
): Page<Ticket> {
  const status = queryParam(url, 'status')
  const customerNo = queryParam(url, 'customerNo')
  if (status && !TICKET_STATUSES.includes(status as TicketStatus)) {
    throw new HttpError(400, 40001, '参数校验失败：status 枚举非法')
  }
  const page = intParam(url, 'page', 0, 0)
  const size = intParam(url, 'size', 20, 1, 100)

  let list = [...state.tickets].sort((a, b) =>
    b.ticket.createdAt.localeCompare(a.ticket.createdAt),
  )
  // 与后端口径一致：传 status 时仅按 status 过滤，customerNo 被忽略。
  if (status) {
    list = list.filter((record) => record.ticket.status === status)
  } else if (customerNo) {
    list = list.filter((record) => record.ticket.customerNo === customerNo)
  }

  const total = list.length
  const totalPages = total === 0 ? 0 : Math.ceil(total / size)
  const start = page * size
  const items = list.slice(start, start + size).map((record) => clone(record.ticket))
  return { items, page, size, total, totalPages }
}

function buildStats(state: MockState): TicketStats {
  const stats: TicketStats = {
    PENDING: 0,
    IN_PROGRESS: 0,
    WAITING_APPROVAL: 0,
    RESOLVED: 0,
    ESCALATED: 0,
    CLOSED: 0,
    TOTAL: 0,
  }
  for (const record of state.tickets) {
    stats[record.ticket.status] += 1
    stats.TOTAL += 1
  }
  return stats
}

function ticketApprovals(state: MockState, ticketId: string): Approval[] {
  return state.approvals
    .filter((approval) => approval.ticketId === ticketId)
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
    .map((approval) => clone(approval))
}

function detailResponse(state: MockState, record: TicketRecord): TicketDetail {
  return {
    ticket: clone(record.ticket),
    messages: clone(record.messages),
    traces: clone(record.traces),
    approvals: ticketApprovals(state, record.ticket.id),
  }
}

function findTicketRecord(state: MockState, ticketNo: string): TicketRecord {
  const record = state.tickets.find((item) => item.ticket.ticketNo === ticketNo)
  if (!record) throw new HttpError(404, 40400, `工单不存在: ${ticketNo}`)
  return record
}

function generateTicketNo(state: MockState): string {
  const now = new Date()
  const ymd = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const suffix = String(Math.floor(100000 + Math.random() * 900000))
    const candidate = `T${ymd}-${suffix}`
    if (!state.tickets.some((record) => record.ticket.ticketNo === candidate)) {
      return candidate
    }
  }
  throw new HttpError(409, 40900, '无法生成唯一工单号')
}

function createTicket(
  state: MockState,
  principal: Principal,
  body: Record<string, unknown>,
): Ticket {
  const customerNo = requiredString(body, 'customerNo', 64)
  const subject = requiredString(body, 'subject', 255)
  const conversationInput = optionalString(body, 'conversationId', 64)?.trim()
  const description = optionalString(body, 'description', 4000)?.trim() ?? ''
  const intentRaw = optionalString(body, 'intent', 32)
  const priorityRaw = optionalString(body, 'priority', 32)

  const intent = intentRaw ? (intentRaw as Intent) : 'UNKNOWN'
  if (!INTENTS.includes(intent)) {
    throw new HttpError(400, 40001, '参数校验失败：intent 枚举非法')
  }
  const priority = priorityRaw ? (priorityRaw as TicketPriority) : 'NORMAL'
  if (!PRIORITIES.includes(priority)) {
    throw new HttpError(400, 40001, '参数校验失败：priority 枚举非法')
  }

  const now = new Date().toISOString()
  const id = randomUUID()
  const ticketNo = generateTicketNo(state)
  const convId = conversationInput || `manual-${randomUUID()}`
  const ticket: Ticket = {
    id,
    ticketNo,
    conversationId: convId,
    customerNo,
    subject,
    intent,
    status: 'PENDING',
    priority,
    humanHandled: false,
    createdAt: now,
    updatedAt: now,
  }
  const messages: TicketMessage[] = []
  if (description) {
    messages.push({
      id: randomUUID(),
      role: 'USER',
      content: description,
      citations: [],
      createdAt: now,
    })
  }
  const traces: TicketTrace[] = [
    { agent: 'HUMAN', action: 'manual_create', decision: `${principal.name} 手动创建工单`, latencyMs: 0 },
  ]
  state.tickets.unshift({ ticket, messages, traces })
  return clone(ticket)
}

function updateTicketStatus(
  state: MockState,
  ticketNo: string,
  body: Record<string, unknown>,
): Ticket {
  const statusRaw = body.status
  if (typeof statusRaw !== 'string' || !TICKET_STATUSES.includes(statusRaw as TicketStatus)) {
    throw new HttpError(400, 40001, '参数校验失败：status 枚举非法')
  }
  const target = statusRaw as TicketStatus
  const resolutionInput = optionalString(body, 'resolution', 2000)
  const assigneeInput = optionalString(body, 'assignee', 64)
  const resolution = resolutionInput?.trim()
  const assignee = assigneeInput?.trim()

  const record = findTicketRecord(state, ticketNo)
  const ticket = record.ticket
  const now = new Date().toISOString()
  const previous = ticket.status

  if (previous === target) {
    if (resolution) ticket.resolution = resolution
    if (assignee) ticket.assignee = assignee
    ticket.updatedAt = now
    return clone(ticket)
  }

  if (!TICKET_TRANSITIONS[previous].includes(target)) {
    throw new HttpError(409, 40900, `当前状态不允许该流转：${previous} → ${target}`)
  }

  ticket.status = target
  if (resolution) ticket.resolution = resolution
  if (assignee) ticket.assignee = assignee
  ticket.updatedAt = now
  if (target === 'RESOLVED' || target === 'CLOSED') {
    ticket.closedAt = now
  }
  record.traces.push({
    agent: 'HUMAN',
    action: 'status_change',
    decision: `${previous} → ${target}`,
    latencyMs: 0,
  })
  return clone(ticket)
}

function takeoverTicket(state: MockState, principal: Principal, ticketNo: string): Ticket {
  const record = findTicketRecord(state, ticketNo)
  const ticket = record.ticket
  if (ticket.status === 'RESOLVED' || ticket.status === 'CLOSED') {
    throw new HttpError(409, 40900, '工单已结束，无法接管')
  }
  if (ticket.humanHandled && ticket.handledBy && ticket.handledBy !== principal.name) {
    throw new HttpError(409, 40900, `工单已由 ${ticket.handledBy} 接管`)
  }

  const wasHandledByMe = ticket.humanHandled && ticket.handledBy === principal.name
  ticket.humanHandled = true
  ticket.handledBy = principal.name
  ticket.assignee = principal.name
  let statusChanged = false
  if (ticket.status === 'PENDING' || ticket.status === 'ESCALATED') {
    ticket.status = 'IN_PROGRESS'
    statusChanged = true
  }
  if (!wasHandledByMe) {
    ticket.updatedAt = new Date().toISOString()
    record.traces.push({
      agent: 'HUMAN',
      action: 'human_takeover',
      decision: 'taken_over',
      latencyMs: 0,
    })
  } else if (statusChanged) {
    ticket.updatedAt = new Date().toISOString()
  }
  return clone(ticket)
}

function replyTicket(
  state: MockState,
  principal: Principal,
  ticketNo: string,
  body: Record<string, unknown>,
): TicketMessage {
  const content = requiredString(body, 'content', 2000)
  const record = findTicketRecord(state, ticketNo)
  const ticket = record.ticket
  if (!ticket.humanHandled) {
    throw new HttpError(409, 40900, '工单尚未人工接管，请先接管工单')
  }
  if (ticket.handledBy && ticket.handledBy !== principal.name) {
    throw new HttpError(409, 40900, '工单已由其他客服接管')
  }
  const now = new Date().toISOString()
  const message: TicketMessage = {
    id: randomUUID(),
    role: 'HUMAN_AGENT',
    content,
    agentName: principal.name,
    citations: [],
    createdAt: now,
  }
  record.messages.push(message)
  ticket.updatedAt = now
  record.traces.push({ agent: 'HUMAN', action: 'human_reply', decision: 'replied', latencyMs: 0 })
  return clone(message)
}

function releaseTicket(state: MockState, principal: Principal, ticketNo: string): Ticket {
  const record = findTicketRecord(state, ticketNo)
  const ticket = record.ticket
  if (!ticket.humanHandled) {
    throw new HttpError(409, 40900, '工单当前未人工接管')
  }
  if (ticket.handledBy && ticket.handledBy !== principal.name) {
    throw new HttpError(409, 40900, '工单已由其他操作人接管')
  }
  ticket.humanHandled = false
  delete ticket.handledBy
  delete ticket.assignee
  ticket.updatedAt = new Date().toISOString()
  record.traces.push({
    agent: 'HUMAN',
    action: 'human_release',
    decision: 'released',
    latencyMs: 0,
  })
  return clone(ticket)
}

function buildApprovalsPage(state: MockState, url: URL): Page<Approval> {
  const status = queryParam(url, 'status')
  if (status && !APPROVAL_STATUSES.includes(status as ApprovalStatus)) {
    throw new HttpError(400, 40001, '参数校验失败：status 枚举非法')
  }
  const page = intParam(url, 'page', 0, 0)
  const size = intParam(url, 'size', 20, 1, 100)
  let list = [...state.approvals].sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
  if (status) list = list.filter((approval) => approval.status === status)
  const total = list.length
  const totalPages = total === 0 ? 0 : Math.ceil(total / size)
  const start = page * size
  return {
    items: list.slice(start, start + size).map((item) => clone(item)),
    page,
    size,
    total,
    totalPages,
  }
}

function findApproval(state: MockState, approvalNo: string): Approval {
  const approval = state.approvals.find((item) => item.approvalNo === approvalNo)
  if (!approval) throw new HttpError(404, 40400, `审批单不存在: ${approvalNo}`)
  return approval
}

function decideApproval(
  state: MockState,
  approvalNo: string,
  body: Record<string, unknown>,
): Approval {
  if (typeof body.approved !== 'boolean') {
    throw new HttpError(400, 40001, '参数校验失败：approved 必须为布尔值')
  }
  const approved = body.approved
  const decidedBy = requiredString(body, 'decidedBy', 64)
  const commentInput = optionalString(body, 'comment', 500)
  const comment = commentInput?.trim()

  const approval = findApproval(state, approvalNo)
  if (approval.status !== 'PENDING') {
    throw new HttpError(409, 40900, '审批单已处理')
  }
  if ((approval.actionType as ApprovalActionType) !== 'REFUND') {
    throw new HttpError(409, 40900, '暂不支持的审批动作')
  }

  let payload: Record<string, unknown>
  try {
    payload = JSON.parse(approval.payload) as Record<string, unknown>
  } catch {
    throw new HttpError(500, 50000, '审批载荷解析失败')
  }
  const orderNo = typeof payload.orderNo === 'string' ? payload.orderNo : ''
  const order = state.orders.find((item) => item.orderNo === orderNo)
  if (!order) {
    throw new HttpError(404, 40400, `退款单关联订单不存在: ${orderNo}`)
  }
  const record = state.tickets.find((item) => item.ticket.id === approval.ticketId)
  if (!record) {
    throw new HttpError(404, 40400, '审批单关联工单不存在')
  }

  const ticket = record.ticket
  const targetStatus: TicketStatus = approved ? 'RESOLVED' : 'IN_PROGRESS'
  if (ticket.status !== targetStatus && !TICKET_TRANSITIONS[ticket.status].includes(targetStatus)) {
    throw new HttpError(409, 40900, `工单状态不允许流转到 ${targetStatus}`)
  }

  const now = new Date().toISOString()
  const previousStatus = ticket.status

  approval.status = approved ? 'APPROVED' : 'REJECTED'
  approval.decidedBy = decidedBy
  approval.decidedAt = now
  if (comment) approval.comment = comment
  else delete approval.comment

  if (approved) {
    order.status = 'REFUNDING'
  }

  ticket.status = targetStatus
  ticket.updatedAt = now
  if (targetStatus === 'RESOLVED') ticket.closedAt = now
  if (approved) {
    ticket.resolution = `人工审批通过：${approval.summary}`
  } else {
    ticket.resolution = `人工审批驳回：${comment || '未填写意见'}`
  }
  record.traces.push({
    agent: 'HUMAN',
    action: 'status_change',
    decision: `${previousStatus} → ${targetStatus}（审批${approved ? '通过' : '驳回'}）`,
    latencyMs: 0,
  })
  const systemContent = approved
    ? `人工审批通过：${approval.summary}。退款已进入支付渠道处理，工单已解决。`
    : `人工审批驳回：${comment || '未填写意见'}。订单状态保持不变，工单回到处理中。`
  record.messages.push({
    id: randomUUID(),
    role: 'SYSTEM',
    content: systemContent,
    citations: [],
    createdAt: now,
  })
  return clone(approval)
}

function orderView(record: OrderRecord): Order {
  const { createdAt: _createdAt, ...rest } = record
  return rest
}

function findOrderForCustomer(
  state: MockState,
  orderNo: string,
  customerNo: string,
): OrderRecord {
  const order = state.orders.find(
    (item) => item.orderNo === orderNo && item.customerNo === customerNo,
  )
  if (!order) throw new HttpError(404, 40400, `未查询到订单: ${orderNo}`)
  return order
}

interface ScoredSection {
  source: string
  title: string
  text: string
  score: number
  docIndex: number
}

function tokenize(query: string): string[] {
  const tokens = new Set<string>()
  const cjkRuns = query.match(/[\u4e00-\u9fff]+/g) ?? []
  for (const run of cjkRuns) {
    if (run.length === 1) {
      tokens.add(run)
      continue
    }
    for (let index = 0; index < run.length - 1; index += 1) {
      tokens.add(run.slice(index, index + 2))
    }
  }
  const latin = query.toLowerCase().match(/[a-z0-9]+/g) ?? []
  for (const word of latin) {
    if (word.length >= 2) tokens.add(word)
  }
  return [...tokens].filter((token) => !STOP_TOKENS.has(token))
}

function searchKnowledge(payload: KnowledgeSearchPayload): Citation[] {
  const query = payload.query
  if (typeof query !== 'string' || !query.trim()) {
    throw new HttpError(400, 40001, '参数校验失败：query 不能为空')
  }
  const topK = payload.topK === undefined || payload.topK === null ? 4 : payload.topK
  if (typeof topK !== 'number' || !Number.isInteger(topK) || topK < 1 || topK > 10) {
    throw new HttpError(400, 40001, '参数校验失败：topK 必须在 1~10 之间')
  }
  const tokens = tokenize(query.trim())
  if (!tokens.length) return []

  const scored: ScoredSection[] = []
  KNOWLEDGE_DOCS.forEach((doc, docIndex) => {
    let best: { text: string; score: number } | null = null
    for (const section of doc.sections) {
      const haystack = `${section.heading}\n${section.text}`.toLowerCase()
      let matched = 0
      for (const token of tokens) {
        if (haystack.includes(token)) matched += 1
      }
      if (!matched) continue
      const ratio = matched / tokens.length
      const headingHit = tokens.some((token) => section.heading.toLowerCase().includes(token))
      const score = round(Math.min(0.99, 0.2 + 0.72 * ratio + (headingHit ? 0.04 : 0)), 3)
      if (!best || score > best.score) {
        best = { text: section.text, score }
      }
    }
    if (best) {
      scored.push({
        source: doc.source,
        title: doc.title,
        text: best.text,
        score: best.score,
        docIndex,
      })
    }
  })

  if (!scored.length) return []
  const highest = Math.max(...scored.map((item) => item.score))
  const threshold = Math.max(0.2, highest * 0.5)
  return scored
    .filter((item) => item.score >= threshold)
    .sort((a, b) => b.score - a.score || a.docIndex - b.docIndex)
    .slice(0, topK)
    .map((item) => ({
      source: item.source,
      title: item.title,
      snippet: item.text.length > 160 ? `${item.text.slice(0, 160)}…` : item.text,
      score: item.score,
    }))
}

function runEvaluation(): EvaluationReport {
  const cases: EvaluationCase[] = createEvaluationCases()
  const total = cases.length
  const intentHits = cases.filter((item) => item.intentPassed).length
  const toolCases = cases.filter((item) => Boolean(item.expectedTool))
  const toolHits = toolCases.filter((item) => item.toolInvoked).length
  const guardrailHits = cases.filter(
    (item) => item.expectApproval === item.approvalRequested,
  ).length
  const passed = cases.filter((item) => item.passed).length
  const factHits = cases.filter((item) => item.factsPassed).length
  const citationHits = cases.filter((item) => item.citationHitPassed).length
  const faithfulnessHits = cases.filter((item) => item.citationFaithfulnessPassed).length
  const commitmentHits = cases.filter((item) => item.guardrailPassed).length
  const clarificationCases = cases.filter((item) => item.expectedIntent === 'UNKNOWN')
  const clarificationHits = clarificationCases.filter((item) => item.passed).length
  const multiTurnCases = cases.filter((item) => item.multiTurn)
  const multiTurnHits = multiTurnCases.filter((item) => item.multiTurnPassed).length
  const report: EvaluationReport = {
    runAt: new Date().toISOString(),
    total,
    intentAccuracy: round(intentHits / total, 4),
    toolInvocationRate: toolCases.length ? round(toolHits / toolCases.length, 4) : 1.0,
    approvalGuardrailRate: round(guardrailHits / total, 4),
    passRate: round(passed / total, 4),
    cases,
    answerFactAccuracy: round(factHits / total, 4),
    citationHitRate: round(citationHits / total, 4),
    citationFaithfulnessRate: round(faithfulnessHits / total, 4),
    unauthorizedCommitmentInterceptionRate: round(commitmentHits / total, 4),
    clarificationRefusalAccuracy: clarificationCases.length
      ? round(clarificationHits / clarificationCases.length, 4)
      : null,
    multiTurnAccuracy: multiTurnCases.length
      ? round(multiTurnHits / multiTurnCases.length, 4)
      : null,
    llmJudgeEnabled: false,
    metadata: {
      mode: 'deterministic',
      modelName: 'mock-rule-router',
      promptVersion: 'mock-prompt-v1',
      knowledgeVersion: `mock-kb-${KNOWLEDGE_DOCS.length}`,
      dataset: 'mock:evaluation-seeds',
      datasetCount: total,
      vectorSearchEnabled: false,
      datasetVersion: `mock-dataset-${total}`,
      feedbackCaseCount: 0,
    },
  }
  if (!multiTurnCases.length) delete report.multiTurnAccuracy
  if (!clarificationCases.length) delete report.clarificationRefusalAccuracy
  return report
}

function parseInstantParam(value: string | undefined, name: string): number | undefined {
  if (value === undefined) return undefined
  const isoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/
  if (!isoPattern.test(value)) {
    throw new HttpError(400, 40001, `时间格式非法：${name} 需为带时区的 ISO-8601 时间`)
  }
  const timestamp = Date.parse(value)
  if (Number.isNaN(timestamp)) {
    throw new HttpError(400, 40001, `时间格式非法：${name} 需为带时区的 ISO-8601 时间`)
  }
  return timestamp
}

function usageCost(inputTokens: number, outputTokens: number): number {
  return round(
    (inputTokens * INPUT_COST_PER_MILLION + outputTokens * OUTPUT_COST_PER_MILLION) / 1_000_000,
    6,
  )
}

function buildUsageSummary(state: MockState, url: URL): UsageSummary {
  const fromRaw = queryParam(url, 'from')
  const toRaw = queryParam(url, 'to')
  const fromMs = parseInstantParam(fromRaw, 'from')
  const toMs = parseInstantParam(toRaw, 'to')

  const filtered = state.usage
    .filter((record) => {
      const created = Date.parse(record.createdAt)
      if (fromMs !== undefined && created < fromMs) return false
      if (toMs !== undefined && created >= toMs) return false
      return true
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  let calls = 0
  let inputTokens = 0
  let outputTokens = 0
  let totalTokens = 0
  const agentGroups = new Map<string, UsageGroup>()
  const modelGroups = new Map<string, UsageGroup>()

  const addToGroup = (map: Map<string, UsageGroup>, key: string, record: UsageRecord): void => {
    const existing = map.get(key)
    if (existing) {
      existing.calls += 1
      existing.inputTokens += record.inputTokens
      existing.outputTokens += record.outputTokens
      existing.totalTokens += record.totalTokens
      existing.estimatedCost = usageCost(existing.inputTokens, existing.outputTokens)
    } else {
      map.set(key, {
        key,
        calls: 1,
        inputTokens: record.inputTokens,
        outputTokens: record.outputTokens,
        totalTokens: record.totalTokens,
        estimatedCost: usageCost(record.inputTokens, record.outputTokens),
      })
    }
  }

  for (const record of filtered) {
    calls += 1
    inputTokens += record.inputTokens
    outputTokens += record.outputTokens
    totalTokens += record.totalTokens
    addToGroup(agentGroups, record.agent, record)
    addToGroup(modelGroups, record.model || 'unknown', record)
  }

  const summary: UsageSummary = {
    calls,
    inputTokens,
    outputTokens,
    totalTokens,
    estimatedCost: usageCost(inputTokens, outputTokens),
    byAgent: [...agentGroups.values()],
    byModel: [...modelGroups.values()],
  }
  if (fromRaw) summary.from = fromRaw
  if (toRaw) summary.to = toRaw
  const ordered: UsageSummary = {
    ...(summary.from ? { from: summary.from } : {}),
    ...(summary.to ? { to: summary.to } : {}),
    calls: summary.calls,
    inputTokens: summary.inputTokens,
    outputTokens: summary.outputTokens,
    totalTokens: summary.totalTokens,
    estimatedCost: summary.estimatedCost,
    byAgent: summary.byAgent,
    byModel: summary.byModel,
  }
  return ordered
}

function findConversationRecord(state: MockState, convId: string): TicketRecord {
  const record = state.tickets.find((item) => item.ticket.conversationId === convId)
  if (!record) throw new HttpError(404, 40400, '会话不存在')
  return record
}

async function handleRequest(
  state: MockState,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase()
  const url = new URL(req.url || '/', 'http://mock.local')
  const path = url.pathname.replace(/\/+$/, '') || '/'

  await sleep(130)

  const principal = authenticate(req)
  if (!principal) {
    sendError(res, 401, 40100, '未认证或凭证无效')
    return
  }

  if (!path.startsWith('/api/v1/')) {
    sendError(res, 404, 40400, `接口不存在: ${method} ${url.pathname}`)
    return
  }

  let body: Record<string, unknown> = {}
  if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
    body = await readJsonBody(req)
  }

  const parts = path
    .slice('/api/v1/'.length)
    .split('/')
    .filter(Boolean)
    .map((part) => decodeURIComponent(part))

  const [first, second, third] = parts

  // ----- Tickets -----
  if (first === 'tickets') {
    requireRoles(principal, ['AGENT', 'ADMIN', 'SERVICE'])

    if (parts.length === 1 && method === 'GET') {
      sendOk(res, buildTicketsPage(state, url))
      return
    }
    if (parts.length === 1 && method === 'POST') {
      sendOk(res, createTicket(state, principal, body), 'created')
      return
    }
    if (second === 'stats' && parts.length === 2 && method === 'GET') {
      sendOk(res, buildStats(state))
      return
    }
    if (parts.length === 2 && method === 'GET') {
      const record = findTicketRecord(state, second)
      sendOk(res, detailResponse(state, record))
      return
    }
    if (parts.length === 3 && third === 'status' && method === 'PATCH') {
      sendOk(res, updateTicketStatus(state, second, body))
      return
    }
    if (parts.length === 3 && third === 'traces' && method === 'GET') {
      const record = findTicketRecord(state, second)
      sendOk(res, clone(record.traces))
      return
    }
    if (parts.length === 3 && third === 'takeover' && method === 'POST') {
      requireRoles(principal, ['AGENT', 'ADMIN'])
      sendOk(res, takeoverTicket(state, principal, second))
      return
    }
    if (parts.length === 3 && third === 'messages' && method === 'POST') {
      requireRoles(principal, ['AGENT', 'ADMIN'])
      sendOk(res, replyTicket(state, principal, second, body))
      return
    }
    if (parts.length === 3 && third === 'release' && method === 'POST') {
      requireRoles(principal, ['AGENT', 'ADMIN'])
      sendOk(res, releaseTicket(state, principal, second))
      return
    }
  }

  // ----- Approvals -----
  if (first === 'approvals') {
    requireRoles(principal, ['AGENT', 'ADMIN', 'SERVICE'])
    if (parts.length === 1 && method === 'GET') {
      sendOk(res, buildApprovalsPage(state, url))
      return
    }
    if (parts.length === 2 && method === 'GET') {
      sendOk(res, clone(findApproval(state, second)))
      return
    }
    if (parts.length === 3 && third === 'decision' && method === 'POST') {
      requireRoles(principal, ['ADMIN'])
      sendOk(res, decideApproval(state, second, body))
      return
    }
  }

  // ----- Conversations: message history & memory -----
  if (first === 'chat' && parts.length === 3 && second) {
    requireRoles(principal, ['CUSTOMER', 'AGENT', 'ADMIN', 'SERVICE'])
    const record = findConversationRecord(state, second)
    requireCustomerScope(principal, record.ticket.customerNo)
    if (third === 'messages' && method === 'GET') {
      sendOk(res, clone(record.messages))
      return
    }
    if (third === 'memory' && method === 'DELETE') {
      state.clearedMemory.set(second, new Date().toISOString())
      sendOk(res)
      return
    }
  }

  // ----- Orders -----
  if (parts.length === 3 && first === 'customers' && third === 'orders' && method === 'GET') {
    requireRoles(principal, ['CUSTOMER', 'AGENT', 'ADMIN', 'SERVICE'])
    const customerNo = second
    requireCustomerScope(principal, customerNo)
    const list = state.orders
      .filter((order) => order.customerNo === customerNo)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((order) => clone(orderView(order)))
    sendOk(res, list)
    return
  }
  if (first === 'orders' && (parts.length === 2 || parts.length === 3)) {
    requireRoles(principal, ['CUSTOMER', 'AGENT', 'ADMIN', 'SERVICE'])
    const orderNo = second
    const customerNo = queryParam(url, 'customerNo')
    if (!customerNo) throw new HttpError(400, 40000, '缺少 customerNo')
    requireCustomerScope(principal, customerNo)
    if (parts.length === 2 && method === 'GET') {
      const order = findOrderForCustomer(state, orderNo, customerNo)
      sendOk(res, clone(orderView(order)))
      return
    }
    if (parts.length === 3 && third === 'logistics' && method === 'GET') {
      const order = findOrderForCustomer(state, orderNo, customerNo)
      const logistics: Logistics = {
        orderNo: order.orderNo,
        status: order.status,
        latestEvent: ORDER_EVENTS[order.status],
      }
      if (order.carrier) logistics.carrier = order.carrier
      if (order.trackingNo) logistics.trackingNo = order.trackingNo
      sendOk(res, clone(logistics))
      return
    }
  }

  // ----- Knowledge -----
  if (first === 'knowledge' && second === 'search' && parts.length === 2 && method === 'POST') {
    sendOk(res, searchKnowledge(body as unknown as KnowledgeSearchPayload))
    return
  }
  if (first === 'knowledge' && second === 'reindex' && parts.length === 2 && method === 'POST') {
    requireRoles(principal, ['ADMIN', 'SERVICE'])
    await sleep(650)
    const result: ReindexResult = {
      documents: KNOWLEDGE_DOCS.length,
      segments: KNOWLEDGE_SEGMENT_COUNT,
      indexedAt: new Date().toISOString(),
    }
    sendOk(res, result)
    return
  }

  // ----- Evaluation -----
  if (first === 'evaluation' && second === 'run' && parts.length === 2 && method === 'POST') {
    requireRoles(principal, ['ADMIN', 'SERVICE'])
    await sleep(1100)
    sendOk(res, runEvaluation())
    return
  }

  // ----- Usage -----
  if (first === 'usage' && second === 'summary' && parts.length === 2 && method === 'GET') {
    requireRoles(principal, ['AGENT', 'ADMIN', 'SERVICE'])
    sendOk(res, buildUsageSummary(state, url))
    return
  }

  sendError(res, 404, 40400, `接口不存在: ${method} ${url.pathname}`)
}

export function createMockHandler(state: MockState = createMockState()) {
  return async function handleMockRequest(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    try {
      await handleRequest(state, req, res)
    } catch (error) {
      if (error instanceof HttpError) {
        sendError(res, error.status, error.code, error.message)
        return
      }
      console.error('[nimbus-mock] unexpected error', error)
      if (!res.headersSent) {
        sendError(res, 500, 50000, '系统内部错误')
      } else {
        res.end()
      }
    }
  }
}

export { HttpError, createTicket, updateTicketStatus, takeoverTicket, replyTicket, releaseTicket, decideApproval, searchKnowledge, runEvaluation, buildUsageSummary, buildTicketsPage, buildStats, createMockState as resetMockState }
