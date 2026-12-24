<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Bot,
  Check,
  ChevronRight,
  ClipboardCopy,
  ExternalLink,
  FileText,
  Headset,
  History,
  Info,
  LoaderCircle,
  LockKeyhole,
  MessageSquareText,
  MessagesSquare,
  PackageSearch,
  RefreshCw,
  Send,
  ShieldCheck,
  Undo2,
  UserCheck,
  Workflow,
} from '@lucide/vue'
import StatusBadge from '@/components/StatusBadge.vue'
import PriorityTag from '@/components/PriorityTag.vue'
import TonePill from '@/components/TonePill.vue'
import MessageThread from '@/components/MessageThread.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import ModalShell from '@/components/ModalShell.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { ApiError, api, errorMessage } from '@/lib/api'
import { canUseAdminActions, sessionState } from '@/lib/session'
import { toast } from '@/lib/toast'
import {
  AGENT_LABELS,
  APPROVAL_ACTION_LABELS,
  APPROVAL_STATUS_LABELS,
  INTENT_LABELS,
  TICKET_STATUS_HINTS,
  TICKET_STATUS_LABELS,
  TICKET_TRANSITIONS,
  TRACE_ACTION_LABELS,
  formatDateTime,
  formatRelative,
  labelOf,
} from '@/lib/format'
import type {
  ApprovalStatus,
  TicketDetail,
  TicketStatus,
  UpdateTicketStatusPayload,
} from '@/types/api'

const route = useRoute()
const ticketNo = computed(() => String(route.params.ticketNo || ''))

const detail = ref<TicketDetail | null>(null)
const loading = ref(true)
const detailRefreshing = ref(false)
const loadError = ref('')
const notFound = ref(false)

const actionBusy = ref<'takeover' | 'release' | ''>('')
const replyText = ref('')
const replyError = ref('')
const sending = ref(false)
const traceRefreshing = ref(false)
const copiedField = ref('')
const showStatusModal = ref(false)
const showReleaseConfirm = ref(false)
const statusError = ref('')
const statusSubmitting = ref(false)

const statusForm = reactive({
  status: '' as TicketStatus | '',
  assignee: '',
  resolution: '',
})

let loadSeq = 0
let copiedTimer: number | undefined

const ticket = computed(() => detail.value?.ticket ?? null)
const messages = computed(() => detail.value?.messages ?? [])
const traces = computed(() => detail.value?.traces ?? [])
const approvals = computed(() => detail.value?.approvals ?? [])

const isClosed = computed(
  () => ticket.value?.status === 'RESOLVED' || ticket.value?.status === 'CLOSED',
)
const canTakeover = computed(
  () => Boolean(ticket.value && !ticket.value.humanHandled && !isClosed.value),
)
const allowedTransitions = computed<TicketStatus[]>(() =>
  ticket.value ? TICKET_TRANSITIONS[ticket.value.status] : [],
)
const canAdmin = computed(() => canUseAdminActions())
const currentSessionName = computed(() => sessionState.current?.name ?? '')

const approvalToneMap: Record<ApprovalStatus, string> = {
  PENDING: 'violet',
  APPROVED: 'teal',
  REJECTED: 'red',
  CANCELLED: 'slate',
}

function approvalTone(status: ApprovalStatus): string {
  return approvalToneMap[status] ?? 'slate'
}

async function loadDetail(silent = false): Promise<void> {
  const seq = ++loadSeq
  if (silent) detailRefreshing.value = true
  else loading.value = true
  loadError.value = ''
  try {
    const result = await api.getTicket(ticketNo.value)
    if (seq !== loadSeq) return
    detail.value = result
    notFound.value = false
  } catch (error) {
    if (seq !== loadSeq) return
    if (error instanceof ApiError && error.status === 404) {
      notFound.value = true
      detail.value = null
    } else {
      loadError.value = errorMessage(error)
      if (silent) toast.error('刷新失败', errorMessage(error))
    }
  } finally {
    if (seq === loadSeq) {
      loading.value = false
      detailRefreshing.value = false
    }
  }
}

async function doTakeover(): Promise<void> {
  if (actionBusy.value) return
  actionBusy.value = 'takeover'
  try {
    await api.takeoverTicket(ticketNo.value)
    toast.success('已接管工单', 'AI 自动回复已暂停，现在可以回复客户或更新状态。')
    await loadDetail(true)
  } catch (error) {
    toast.error('接管失败', errorMessage(error))
    await loadDetail(true)
  } finally {
    actionBusy.value = ''
  }
}

function askRelease(): void {
  showReleaseConfirm.value = true
}

async function confirmRelease(): Promise<void> {
  if (actionBusy.value) return
  actionBusy.value = 'release'
  try {
    await api.releaseTicket(ticketNo.value)
    showReleaseConfirm.value = false
    toast.success('已交还 AI', '人工接管已解除，客户消息会重新由 Agent 自动处理。')
    await loadDetail(true)
  } catch (error) {
    showReleaseConfirm.value = false
    toast.error('交还失败', errorMessage(error))
    await loadDetail(true)
  } finally {
    actionBusy.value = ''
  }
}

async function sendReply(): Promise<void> {
  if (sending.value) return
  const content = replyText.value.trim()
  replyError.value = ''
  if (!content) {
    replyError.value = '请输入回复内容。'
    return
  }
  if (content.length > 2000) {
    replyError.value = '回复内容不能超过 2000 个字符。'
    return
  }
  sending.value = true
  try {
    await api.replyTicket(ticketNo.value, content)
    replyText.value = ''
    toast.success('回复已发送', '消息以人工客服身份写入会话，并同步到短期记忆。')
    await loadDetail(true)
  } catch (error) {
    replyError.value = errorMessage(error)
    toast.error('发送失败', errorMessage(error))
    await loadDetail(true)
  } finally {
    sending.value = false
  }
}

async function refreshTraces(): Promise<void> {
  if (traceRefreshing.value) return
  traceRefreshing.value = true
  try {
    const fresh = await api.getTicketTraces(ticketNo.value)
    if (detail.value) detail.value = { ...detail.value, traces: fresh }
    toast.success('执行轨迹已刷新', `共 ${fresh.length} 个步骤`)
  } catch (error) {
    toast.error('刷新轨迹失败', errorMessage(error))
  } finally {
    traceRefreshing.value = false
  }
}

async function copyText(value: string, field: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value)
    copiedField.value = field
    toast.success('已复制', value)
    if (copiedTimer) window.clearTimeout(copiedTimer)
    copiedTimer = window.setTimeout(() => {
      if (copiedField.value === field) copiedField.value = ''
    }, 1800)
  } catch {
    toast.error('复制失败', '请手动选中文本后复制。')
  }
}

function openStatusModal(): void {
  if (!ticket.value) return
  statusForm.status = ''
  statusForm.assignee =
    ticket.value.assignee && ticket.value.assignee !== 'human-queue' ? ticket.value.assignee : ''
  statusForm.resolution = ticket.value.resolution ?? ''
  statusError.value = ''
  showStatusModal.value = true
}

async function submitStatus(): Promise<void> {
  if (statusSubmitting.value || !ticket.value) return
  if (!statusForm.status) {
    statusError.value = '请选择目标状态。'
    return
  }
  const previous = ticket.value.status
  const target = statusForm.status
  const payload: UpdateTicketStatusPayload = { status: target }
  if (statusForm.assignee.trim()) payload.assignee = statusForm.assignee.trim()
  if (statusForm.resolution.trim()) payload.resolution = statusForm.resolution.trim()
  statusSubmitting.value = true
  statusError.value = ''
  try {
    await api.updateTicketStatus(ticketNo.value, payload)
    showStatusModal.value = false
    toast.success(
      '工单状态已更新',
      previous === target
        ? `状态保持为“${TICKET_STATUS_LABELS[target]}”。`
        : `${TICKET_STATUS_LABELS[previous]} → ${TICKET_STATUS_LABELS[target]}`,
    )
    await loadDetail(true)
  } catch (error) {
    statusError.value = errorMessage(error)
  } finally {
    statusSubmitting.value = false
  }
}

watch(ticketNo, () => {
  if (ticketNo.value) void loadDetail()
})

onMounted(() => {
  void loadDetail()
})
</script>

<template>
  <div class="ticket-detail">
    <div class="detail-topbar">
      <RouterLink to="/tickets" class="back-link">
        <ArrowLeft :size="15" />
        返回工单列表
      </RouterLink>
    </div>

    <section v-if="loading && !detail" class="panel">
      <LoadingBlock label="正在加载工单详情…" />
    </section>

    <section v-else-if="notFound" class="panel">
      <EmptyState
        :icon="FileText"
        title="工单不存在"
        :description="`未找到工单 ${ticketNo}，请检查工单号是否正确，或返回列表重新选择。`"
      >
        <RouterLink to="/tickets" class="btn btn-secondary">
          <ArrowLeft />
          返回工单列表
        </RouterLink>
      </EmptyState>
    </section>

    <section v-else-if="loadError && !detail" class="panel">
      <EmptyState :icon="AlertCircle" title="工单详情加载失败" :description="loadError">
        <button type="button" class="btn btn-secondary" @click="loadDetail()">
          <RefreshCw />
          重试
        </button>
      </EmptyState>
    </section>

    <template v-else-if="detail && ticket">
      <header class="panel ticket-head">
        <div class="ticket-head-main">
          <div class="ticket-head-tags">
            <span class="ticket-no-lg mono">{{ ticket.ticketNo }}</span>
            <StatusBadge :status="ticket.status" />
            <PriorityTag :priority="ticket.priority" />
            <TonePill tone="slate" small>
              {{ INTENT_LABELS[ticket.intent] ?? ticket.intent }}
            </TonePill>
            <TonePill v-if="ticket.humanHandled" tone="teal" dot small>
              人工接管中 · {{ ticket.handledBy || ticket.assignee || '—' }}
            </TonePill>
          </div>

          <h1 class="ticket-subject-lg">{{ ticket.subject }}</h1>

          <dl class="ticket-meta-grid">
            <div>
              <dt>客户</dt>
              <dd>
                <RouterLink
                  class="meta-link mono"
                  :to="{ path: '/orders', query: { customerNo: ticket.customerNo } }"
                >
                  {{ ticket.customerNo }}
                </RouterLink>
              </dd>
            </div>
            <div>
              <dt>会话 ID</dt>
              <dd>
                <button
                  type="button"
                  class="copy-chip mono"
                  :title="`点击复制：${ticket.conversationId}`"
                  @click="copyText(ticket.conversationId, 'conversation')"
                >
                  <span>{{ ticket.conversationId }}</span>
                  <Check v-if="copiedField === 'conversation'" :size="12" />
                  <ClipboardCopy v-else :size="12" />
                </button>
              </dd>
            </div>
            <div>
              <dt>处理人</dt>
              <dd>{{ ticket.assignee || '未分配' }}</dd>
            </div>
            <div>
              <dt>创建时间</dt>
              <dd class="tnum">{{ formatDateTime(ticket.createdAt) }}</dd>
            </div>
            <div>
              <dt>更新时间</dt>
              <dd class="tnum">{{ formatDateTime(ticket.updatedAt) }}</dd>
            </div>
            <div v-if="ticket.closedAt">
              <dt>关闭时间</dt>
              <dd class="tnum">{{ formatDateTime(ticket.closedAt) }}</dd>
            </div>
          </dl>

          <div v-if="ticket.resolution" class="resolution-box">
            <span class="resolution-label">处理结果</span>
            <p>{{ ticket.resolution }}</p>
          </div>
        </div>

        <div class="ticket-head-side">
          <div class="ticket-head-actions">
            <button
              v-if="canTakeover"
              type="button"
              class="btn btn-primary"
              :disabled="actionBusy !== ''"
              @click="doTakeover"
            >
              <LoaderCircle v-if="actionBusy === 'takeover'" class="spin" />
              <UserCheck v-else />
              {{ actionBusy === 'takeover' ? '接管中…' : '人工接管' }}
            </button>
            <button
              v-if="ticket.humanHandled"
              type="button"
              class="btn btn-outline-danger"
              :disabled="actionBusy !== ''"
              @click="askRelease"
            >
              <LoaderCircle v-if="actionBusy === 'release'" class="spin" />
              <Undo2 v-else />
              交还 AI
            </button>
            <button
              type="button"
              class="btn btn-secondary"
              :disabled="allowedTransitions.length === 0"
              :title="allowedTransitions.length === 0 ? '当前状态为终态，不可再流转' : '更新工单状态'"
              @click="openStatusModal"
            >
              <Workflow />
              更新状态
            </button>
          </div>
          <p class="head-note">
            <Info :size="14" aria-hidden="true" />
            <span v-if="ticket.status === 'CLOSED'">工单已关闭，处于终态，不可再接管、回复或流转状态；如仍处于人工接管，可交还 AI 解除。</span>
            <span v-else-if="ticket.status === 'RESOLVED'">工单已解决，不可继续接管或回复，仅可继续流转为已关闭{{ ticket.humanHandled ? '；可交还 AI 解除人工接管' : '' }}。</span>
            <span v-else-if="!ticket.humanHandled">尚未人工接管，AI 自动回复保持开启。</span>
            <span v-else>当前接管人 {{ ticket.handledBy || '—' }}，可回复客户或更新状态。</span>
          </p>
        </div>
      </header>

      <div class="detail-grid">
        <section class="panel conversation-panel">
          <header class="panel-head is-bordered">
            <div>
              <h2 class="panel-title">
                <MessageSquareText />
                对话记录
              </h2>
              <p class="panel-sub">共 {{ messages.length }} 条消息，按创建时间升序排列</p>
            </div>
            <button
              type="button"
              class="icon-btn"
              title="刷新工单详情"
              aria-label="刷新工单详情"
              :disabled="detailRefreshing"
              @click="loadDetail(true)"
            >
              <RefreshCw :class="{ spin: detailRefreshing }" />
            </button>
          </header>

          <div class="conversation-body">
            <div
              class="ai-state"
              :class="isClosed ? 'is-closed' : ticket.humanHandled ? 'is-paused' : 'is-active'"
            >
              <component
                :is="isClosed ? LockKeyhole : ticket.humanHandled ? Headset : Bot"
                :size="15"
                aria-hidden="true"
              />
              <span v-if="isClosed">工单已结束，AI 自动回复与人工回复均已停止。</span>
              <span v-else-if="ticket.humanHandled">
                人工接管中，AI 自动回复已暂停。客户新消息会等待人工处理。
              </span>
              <span v-else>AI 自动回复运行中。接管后 AI 将暂停，等待人工回复。</span>
            </div>

            <MessageThread v-if="messages.length" :messages="messages" />
            <EmptyState
              v-else
              :icon="MessageSquareText"
              title="暂无对话消息"
              description="该工单还没有写入任何消息。"
            />
          </div>

          <footer class="composer">
            <template v-if="ticket.humanHandled && !isClosed">
              <div class="composer-head">
                <label class="field-label" for="human-reply">
                  <Headset :size="14" aria-hidden="true" />
                  以人工客服身份回复
                </label>
                <span class="counter">{{ replyText.length }} / 2000</span>
              </div>
              <textarea
                id="human-reply"
                v-model="replyText"
                class="textarea composer-input"
                rows="3"
                maxlength="2000"
                placeholder="输入回复内容，客户会以 HUMAN_AGENT 消息收到，并同步到会话短期记忆…"
                :disabled="sending"
                @input="replyError = ''"
                @keydown.ctrl.enter.prevent="sendReply"
                @keydown.meta.enter.prevent="sendReply"
              />
              <p v-if="replyError" class="field-error">{{ replyError }}</p>
              <div class="composer-foot">
                <span class="field-hint">
                  当前接管人：{{ ticket.handledBy || currentSessionName || '—' }} · 按 Ctrl / ⌘ + Enter 发送
                </span>
                <button
                  type="button"
                  class="btn btn-primary"
                  :disabled="sending || !replyText.trim()"
                  @click="sendReply"
                >
                  <LoaderCircle v-if="sending" class="spin" />
                  <Send v-else />
                  {{ sending ? '发送中…' : '发送回复' }}
                </button>
              </div>
            </template>

            <div v-else class="composer-locked">
              <div class="composer-locked-copy">
                <span class="composer-lock-icon">
                  <LockKeyhole :size="15" aria-hidden="true" />
                </span>
                <div>
                  <p>{{ isClosed ? '工单已结束，无法发送人工回复。' : '先接管工单，才能发送人工回复。' }}</p>
                  <span>
                    {{
                      isClosed
                        ? '已解决或已关闭的工单不能人工接管。'
                        : '接管会暂停 AI 自动回复，并将处理人设置为当前操作人。'
                    }}
                  </span>
                </div>
              </div>
              <button
                v-if="canTakeover"
                type="button"
                class="btn btn-primary"
                :disabled="actionBusy !== ''"
                @click="doTakeover"
              >
                <LoaderCircle v-if="actionBusy === 'takeover'" class="spin" />
                <UserCheck v-else />
                人工接管
              </button>
            </div>
          </footer>
        </section>

        <aside class="detail-side">
          <section class="panel side-card">
            <header class="panel-head is-bordered">
              <div>
                <h2 class="panel-title">
                  <ShieldCheck />
                  关联审批
                </h2>
                <p class="panel-sub">
                  {{ approvals.length ? `共 ${approvals.length} 条审批记录` : '该工单没有关联审批单' }}
                </p>
              </div>
            </header>
            <div class="side-body">
              <EmptyState
                v-if="!approvals.length"
                :icon="ShieldCheck"
                title="暂无关联审批"
                description="退款、修改订单等敏感操作会在这里生成审批单。"
              />
              <div v-else class="approval-cards">
                <article
                  v-for="approval in approvals"
                  :key="approval.id"
                  class="approval-card"
                  :class="`status-${approval.status.toLowerCase()}`"
                >
                  <div class="approval-card-top">
                    <RouterLink
                      class="approval-no mono"
                      :to="{ path: '/approvals', query: { open: approval.approvalNo } }"
                    >
                      {{ approval.approvalNo }}
                    </RouterLink>
                    <TonePill :tone="approvalTone(approval.status)" dot small>
                      {{ APPROVAL_STATUS_LABELS[approval.status] }}
                    </TonePill>
                  </div>
                  <p class="approval-summary">{{ approval.summary }}</p>
                  <div class="approval-meta">
                    <span>{{ labelOf(APPROVAL_ACTION_LABELS, approval.actionType) }} · 申请方 {{ approval.requestedBy }}</span>
                    <span :title="formatDateTime(approval.requestedAt)">
                      {{ formatRelative(approval.requestedAt) }}
                    </span>
                  </div>
                  <template v-if="approval.status !== 'PENDING'">
                    <div class="approval-decision">
                      <span>审批人 {{ approval.decidedBy || '—' }}</span>
                      <span v-if="approval.decidedAt" class="tnum">{{ formatDateTime(approval.decidedAt) }}</span>
                    </div>
                    <p v-if="approval.comment" class="approval-comment">“{{ approval.comment }}”</p>
                  </template>
                  <div v-if="approval.status === 'PENDING'" class="approval-card-foot">
                    <RouterLink
                      class="btn btn-sm"
                      :class="canAdmin ? 'btn-primary' : 'btn-secondary'"
                      :to="{ path: '/approvals', query: { open: approval.approvalNo } }"
                    >
                      <ArrowUpRight />
                      {{ canAdmin ? '前往审批中心处理' : '查看审批详情' }}
                    </RouterLink>
                    <span v-if="!canAdmin" class="approval-admin-hint">仅管理员可决策</span>
                  </div>
                </article>
              </div>
            </div>
          </section>

          <section class="panel side-card">
            <header class="panel-head is-bordered">
              <div>
                <h2 class="panel-title">
                  <History />
                  Agent 执行轨迹
                </h2>
                <p class="panel-sub">共 {{ traces.length }} 个步骤，按执行顺序排列</p>
              </div>
              <button
                type="button"
                class="icon-btn"
                title="通过轨迹接口刷新"
                aria-label="刷新执行轨迹"
                :disabled="traceRefreshing"
                @click="refreshTraces"
              >
                <RefreshCw :class="{ spin: traceRefreshing }" />
              </button>
            </header>
            <div class="side-body">
              <EmptyState
                v-if="!traces.length"
                :icon="History"
                title="暂无执行轨迹"
                description="Agent 路由、工具调用与人工操作会记录在这里。"
              />
              <ol v-else class="trace-list">
                <li
                  v-for="(trace, index) in traces"
                  :key="`${trace.action}-${index}`"
                  class="trace-item"
                >
                  <span class="trace-index tnum" aria-hidden="true">
                    {{ String(index + 1).padStart(2, '0') }}
                  </span>
                  <div class="trace-content">
                    <div class="trace-head">
                      <span class="trace-agent">{{ labelOf(AGENT_LABELS, trace.agent) }}</span>
                      <span class="trace-action">
                        {{ TRACE_ACTION_LABELS[trace.action] ?? trace.action }}
                      </span>
                      <span class="trace-latency tnum">{{ trace.latencyMs }} ms</span>
                    </div>
                    <p class="trace-decision">{{ trace.decision }}</p>
                  </div>
                </li>
              </ol>
            </div>
          </section>

          <section class="panel side-card">
            <header class="panel-head is-bordered">
              <div>
                <h2 class="panel-title">
                  <ExternalLink />
                  关联入口
                </h2>
              </div>
            </header>
            <div class="link-list">
              <RouterLink
                class="side-link"
                :to="{ path: '/conversations', query: { conversationId: ticket.conversationId } }"
              >
                <span class="side-link-icon is-blue">
                  <MessagesSquare :size="16" />
                </span>
                <span class="side-link-copy">
                  <b>查看会话档案</b>
                  <small>消息历史与短期记忆管理</small>
                </span>
                <ChevronRight :size="15" />
              </RouterLink>
              <RouterLink
                class="side-link"
                :to="{ path: '/orders', query: { customerNo: ticket.customerNo } }"
              >
                <span class="side-link-icon is-teal">
                  <PackageSearch :size="16" />
                </span>
                <span class="side-link-copy">
                  <b>查看客户订单</b>
                  <small>{{ ticket.customerNo }} 的订单与物流</small>
                </span>
                <ChevronRight :size="15" />
              </RouterLink>
            </div>
          </section>
        </aside>
      </div>
    </template>

    <ModalShell
      v-if="showStatusModal && ticket"
      title="更新工单状态"
      :subtitle="`当前状态：${TICKET_STATUS_LABELS[ticket.status]}（${ticket.status}）`"
      size="md"
      @close="showStatusModal = false"
    >
      <form id="status-form" class="status-form" novalidate @submit.prevent="submitStatus">
        <fieldset class="status-fieldset">
          <legend class="field-label">目标状态 <span class="req">*</span></legend>
          <div v-if="allowedTransitions.length" class="status-options">
            <label
              v-for="next in allowedTransitions"
              :key="next"
              class="status-option"
              :class="{ selected: statusForm.status === next }"
            >
              <input
                v-model="statusForm.status"
                class="sr-only"
                type="radio"
                name="status-target"
                :value="next"
              />
              <span class="status-option-radio" aria-hidden="true">
                <Check v-if="statusForm.status === next" :size="12" />
              </span>
              <span class="status-option-copy">
                <StatusBadge :status="next" small />
                <small>{{ TICKET_STATUS_HINTS[next] }}</small>
              </span>
            </label>
          </div>
          <p v-else class="field-hint">当前状态为终态，没有可流转的目标状态。</p>
        </fieldset>

        <div class="field">
          <label class="field-label" for="status-assignee">处理人（可选）</label>
          <input
            id="status-assignee"
            v-model="statusForm.assignee"
            class="input"
            type="text"
            maxlength="64"
            placeholder="例如 local-agent；留空不修改"
            autocomplete="off"
          />
          <span class="field-hint">只有非空字符串才会覆盖当前处理人。</span>
        </div>

        <div class="field">
          <div class="label-row">
            <label class="field-label" for="status-resolution">处理结果说明（可选）</label>
            <span class="counter">{{ statusForm.resolution.length }} / 2000</span>
          </div>
          <textarea
            id="status-resolution"
            v-model="statusForm.resolution"
            class="textarea"
            rows="3"
            maxlength="2000"
            placeholder="例如：已补发并客户确认收货"
          />
          <span class="field-hint">
            留空不会清除已有说明。目标为已解决或已关闭时，后端会写入关闭时间并记录状态流转轨迹。
          </span>
        </div>

        <div v-if="statusError" class="alert alert-danger" role="alert">
          <AlertCircle />
          <span>{{ statusError }}</span>
        </div>
      </form>

      <template #footer>
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="statusSubmitting"
          @click="showStatusModal = false"
        >
          取消
        </button>
        <button
          type="submit"
          form="status-form"
          class="btn btn-primary"
          :disabled="statusSubmitting || !statusForm.status"
        >
          <LoaderCircle v-if="statusSubmitting" class="spin" />
          {{ statusSubmitting ? '更新中…' : '确认更新状态' }}
        </button>
      </template>
    </ModalShell>

    <ConfirmDialog
      v-if="showReleaseConfirm && ticket"
      title="交还 AI 处理？"
      :message="`交还后将解除人工接管，清除当前处理人 ${ticket.handledBy || ticket.assignee || ''}；客户后续消息会重新由 Agent 自动处理。`"
      confirm-label="交还 AI"
      tone="danger"
      :loading="actionBusy === 'release'"
      @cancel="showReleaseConfirm = false"
      @confirm="confirmRelease"
    />
  </div>
</template>

<style scoped>
.detail-topbar {
  margin-bottom: 14px;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 6px 4px 0;
  border-radius: 6px;
  font-size: 12.5px;
  font-weight: 650;
  color: var(--text-2);
}

.back-link:hover {
  color: var(--signal-strong);
}

.ticket-head {
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  margin-bottom: 18px;
  padding: 20px 22px 18px 25px;
  overflow: hidden;
}

.ticket-head::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  background: linear-gradient(180deg, var(--signal) 0%, #f39a72 100%);
}

.ticket-head-main {
  flex: 1 1 520px;
  min-width: 0;
}

.ticket-head-tags {
  display: flex;
  align-items: center;
  gap: 7px 8px;
  flex-wrap: wrap;
}

.ticket-no-lg {
  padding: 3px 8px;
  border-radius: 7px;
  background: var(--surface-3);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
}

.ticket-subject-lg {
  margin-top: 11px;
  font-size: clamp(20px, 2.2vw, 27px);
  font-weight: 750;
  line-height: 1.28;
  letter-spacing: -0.03em;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.ticket-meta-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 26px;
  margin-top: 14px;
}

.ticket-meta-grid > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.ticket-meta-grid dt {
  font-size: 11px;
  color: var(--text-3);
}

.ticket-meta-grid dd {
  max-width: 280px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.meta-link {
  color: var(--blue-ink);
  font-size: 12px;
}

.meta-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.copy-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 260px;
  padding: 2px 7px;
  border: none;
  border-radius: 6px;
  background: var(--surface-3);
  color: var(--ink-800);
  font-size: 11.5px;
  font-weight: 500;
  transition: background-color 0.15s ease;
}

.copy-chip:hover {
  background: var(--canvas-deep);
}

.copy-chip span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.copy-chip svg {
  flex: none;
  color: var(--text-3);
}

.resolution-box {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 14px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface-2);
}

.resolution-label {
  flex: none;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--ink-900);
  color: #fff;
  font-size: 11px;
  font-weight: 650;
}

.resolution-box p {
  font-size: 13px;
  line-height: 1.6;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.ticket-head-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  max-width: 100%;
}

.ticket-head-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.head-note {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 5px;
  max-width: 340px;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--text-3);
  text-align: right;
}

.head-note svg {
  margin-top: 2px;
  flex: none;
}

.detail-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.62fr) minmax(320px, 1fr);
  gap: 18px;
  align-items: start;
}

.conversation-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.conversation-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 18px 22px 22px;
}

.ai-state {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 11px;
  border-radius: 10px;
  font-size: 12.5px;
  line-height: 1.55;
}

.ai-state svg {
  margin-top: 2px;
  flex: none;
}

.ai-state.is-paused {
  background: var(--teal-soft);
  color: var(--teal-ink);
}

.ai-state.is-active {
  background: var(--surface-3);
  color: var(--text-2);
}

.ai-state.is-closed {
  background: var(--slate-soft);
  color: var(--slate-ink);
}

.composer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 22px 18px;
  border-top: 1px solid var(--line);
  background: var(--surface-2);
}

.composer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.composer-input {
  background: var(--surface);
  min-height: 88px;
}

.composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.composer-locked {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.composer-locked-copy {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  flex: 1 1 260px;
}

.composer-lock-icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--surface-3);
  color: var(--text-2);
  flex: none;
}

.composer-locked-copy p {
  font-size: 13px;
  font-weight: 650;
  color: var(--ink-900);
}

.composer-locked-copy span {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-3);
}

.detail-side {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.side-card {
  overflow: hidden;
}

.side-body {
  padding: 14px 18px 18px;
}

.approval-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.approval-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}

.approval-card.status-pending {
  border-color: rgba(101, 71, 217, 0.28);
  background: #fbfaff;
}

.approval-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.approval-no {
  border-radius: 5px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--blue-ink);
}

.approval-no:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.approval-summary {
  font-size: 13px;
  font-weight: 650;
  line-height: 1.5;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.approval-meta,
.approval-decision {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px 10px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--text-3);
}

.approval-comment {
  padding: 6px 8px;
  border-radius: 7px;
  background: var(--surface-2);
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.approval-card-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 2px;
}

.approval-admin-hint {
  font-size: 11.5px;
  color: var(--text-3);
}

.trace-list {
  display: flex;
  flex-direction: column;
}

.trace-item {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding-bottom: 15px;
}

.trace-item:last-child {
  padding-bottom: 0;
}

.trace-item:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 13px;
  top: 24px;
  bottom: 0;
  width: 1px;
  background: var(--line-strong);
}

.trace-index {
  z-index: 1;
  display: grid;
  place-items: center;
  width: 28px;
  height: 22px;
  border-radius: 7px;
  background: var(--ink-900);
  color: #fff;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 600;
  flex: none;
}

.trace-content {
  flex: 1;
  min-width: 0;
  padding-top: 1px;
}

.trace-head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.trace-agent {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-900);
}

.trace-action {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--surface-3);
  color: var(--text-2);
  font-family: var(--font-mono);
  font-size: 10.5px;
}

.trace-latency {
  margin-left: auto;
  font-size: 10.5px;
  color: var(--text-3);
  white-space: nowrap;
}

.trace-decision {
  margin-top: 3px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.link-list {
  display: flex;
  flex-direction: column;
}

.side-link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  border-bottom: 1px solid var(--line);
  transition: background-color 0.15s ease;
}

.side-link:last-child {
  border-bottom: none;
}

.side-link:hover {
  background: var(--surface-2);
}

.side-link-icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  flex: none;
}

.side-link-icon.is-blue {
  background: var(--blue-soft);
  color: var(--blue-ink);
}

.side-link-icon.is-teal {
  background: var(--teal-soft);
  color: var(--teal-ink);
}

.side-link-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.side-link-copy b {
  font-size: 13px;
  font-weight: 650;
  color: var(--ink-900);
}

.side-link-copy small {
  font-size: 11.5px;
  color: var(--text-3);
}

.side-link > svg {
  color: var(--text-3);
  flex: none;
}

.status-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.status-fieldset {
  margin: 0;
  padding: 0;
  border: none;
}

.status-fieldset legend {
  padding: 0;
  margin-bottom: 8px;
}

.status-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.status-option {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 11px;
  border: 1.5px solid var(--line);
  border-radius: 11px;
  background: var(--surface);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.status-option:hover {
  border-color: var(--line-strong);
  background: var(--surface-2);
}

.status-option.selected {
  border-color: var(--signal-strong);
  background: #fffaf7;
}

.status-option:focus-within {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}

.status-option-radio {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  margin-top: 1px;
  border: 1.5px solid var(--line-strong);
  border-radius: 50%;
  color: #fff;
  flex: none;
}

.status-option.selected .status-option-radio {
  border-color: var(--signal-strong);
  background: var(--signal-strong);
}

.status-option-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}

.status-option-copy small {
  font-size: 11px;
  line-height: 1.45;
  color: var(--text-3);
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

@media (max-width: 1180px) {
  .detail-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .detail-side {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
  }
}

@media (max-width: 760px) {
  .detail-side {
    grid-template-columns: minmax(0, 1fr);
  }

  .ticket-head {
    padding: 18px 16px 16px 20px;
  }

  .ticket-head-side {
    align-items: flex-start;
    width: 100%;
  }

  .ticket-head-actions {
    justify-content: flex-start;
  }

  .head-note {
    justify-content: flex-start;
    text-align: left;
  }

  .conversation-body,
  .composer {
    padding-left: 16px;
    padding-right: 16px;
  }

  .status-options {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
