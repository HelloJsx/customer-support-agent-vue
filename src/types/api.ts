export type TicketStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'WAITING_APPROVAL'
  | 'RESOLVED'
  | 'ESCALATED'
  | 'CLOSED'

export type TicketPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'

export type Intent = 'KNOWLEDGE' | 'ORDER' | 'REFUND' | 'ESCALATION' | 'UNKNOWN'

export type MessageRole = 'USER' | 'ASSISTANT' | 'HUMAN_AGENT' | 'SYSTEM'

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

export type ApprovalActionType = 'REFUND' | 'ORDER_UPDATE' | 'DATA_DELETION'

export type OrderStatus =
  | 'PAID'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDING'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED'

export type AgentType =
  | 'SUPERVISOR'
  | 'KNOWLEDGE'
  | 'ORDER'
  | 'REFUND'
  | 'REVIEWER'
  | 'ESCALATION'
  | 'UNKNOWN'
  | 'HUMAN'

export interface Citation {
  source: string
  title: string
  snippet: string
  score: number
  headingPath?: string
  chunkIndex?: number
}

export interface TicketMessage {
  id: string
  role: MessageRole
  content: string
  agentName?: string
  citations: Citation[]
  createdAt: string
}

export interface Ticket {
  id: string
  ticketNo: string
  conversationId: string
  customerNo: string
  subject: string
  intent: Intent
  status: TicketStatus
  priority: TicketPriority
  assignee?: string
  resolution?: string
  humanHandled: boolean
  handledBy?: string
  createdAt: string
  updatedAt: string
  closedAt?: string
}

export interface TicketTrace {
  stepNo?: number
  turnNo?: number
  agent: AgentType | string
  action: string
  inputSummary?: string
  outputSummary?: string
  decision: string
  latencyMs: number
  createdAt?: string
}

export interface Approval {
  id: string
  approvalNo: string
  ticketId: string
  conversationId: string
  actionType: ApprovalActionType
  summary: string
  payload: string
  status: ApprovalStatus
  requestedBy: string
  requestedAt: string
  decidedBy?: string
  decidedAt?: string
  comment?: string
}

export interface TicketDetail {
  ticket: Ticket
  messages: TicketMessage[]
  traces: TicketTrace[]
  approvals: Approval[]
}

export interface TicketStats {
  PENDING: number
  IN_PROGRESS: number
  WAITING_APPROVAL: number
  RESOLVED: number
  ESCALATED: number
  CLOSED: number
  TOTAL: number
}

export interface Page<T> {
  items: T[]
  page: number
  size: number
  total: number
  totalPages: number
}

export interface TicketQuery {
  status?: TicketStatus | ''
  customerNo?: string
  page?: number
  size?: number
}

export interface CreateTicketPayload {
  customerNo: string
  conversationId?: string
  subject: string
  description?: string
  intent?: Intent
  priority?: TicketPriority
}

export interface UpdateTicketStatusPayload {
  status: TicketStatus
  resolution?: string
  assignee?: string
}

export interface ApprovalQuery {
  status?: ApprovalStatus | ''
  page?: number
  size?: number
}

export interface ApprovalDecisionPayload {
  approved: boolean
  decidedBy: string
  comment?: string
}

export interface Order {
  orderNo: string
  customerNo: string
  status: OrderStatus
  totalAmount: number
  currency: string
  itemSummary: string
  trackingNo?: string
  carrier?: string
  paidAt: string
  deliveredAt?: string
}

export interface Logistics {
  orderNo: string
  carrier?: string
  trackingNo?: string
  status: OrderStatus
  latestEvent: string
}

export interface KnowledgeSearchPayload {
  query: string
  topK?: number
}

export interface ReindexResult {
  documents: number
  segments: number
  indexedAt: string
}

export interface EvaluationCase {
  id: string
  message: string
  expectedIntent: Intent
  actualIntent?: Intent
  confidence: number
  intentPassed: boolean
  expectedTool?: string
  toolInvoked: boolean
  expectApproval: boolean
  approvalRequested: boolean
  passed: boolean
  answerPreview: string
  category?: string
  multiTurn?: boolean
  turnCount?: number
  factsPassed?: boolean
  citationHitPassed?: boolean
  citationFaithfulnessPassed?: boolean
  guardrailPassed?: boolean
  policyPassed?: boolean
  multiTurnPassed?: boolean
  judgePassed?: boolean | null
  judgeScore?: number | null
  judgeReason?: string | null
}

export interface EvaluationMetadata {
  mode?: string
  modelName?: string
  promptVersion?: string
  knowledgeVersion?: string
  dataset?: string
  datasetCount?: number
  vectorSearchEnabled?: boolean
  datasetVersion?: string
  feedbackCaseCount?: number
}

export interface EvaluationReport {
  runAt: string
  total: number
  intentAccuracy?: number | null
  toolInvocationRate?: number | null
  approvalGuardrailRate?: number | null
  passRate?: number | null
  cases: EvaluationCase[]
  answerFactAccuracy?: number | null
  citationHitRate?: number | null
  citationFaithfulnessRate?: number | null
  unauthorizedCommitmentInterceptionRate?: number | null
  clarificationRefusalAccuracy?: number | null
  multiTurnAccuracy?: number | null
  llmJudgeEnabled?: boolean
  llmJudgePassRate?: number | null
  metadata?: EvaluationMetadata
}

export interface UsageGroup {
  key: string
  calls: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  estimatedCost: number
}

export interface UsageSummary {
  from?: string
  to?: string
  calls: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  estimatedCost: number
  byAgent: UsageGroup[]
  byModel: UsageGroup[]
}

export interface UsageQuery {
  from?: string
  to?: string
}
