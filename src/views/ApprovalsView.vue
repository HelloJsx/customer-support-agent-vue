<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import TonePill from '@/components/TonePill.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ModalShell from '@/components/ModalShell.vue'
import { api, errorMessage } from '@/lib/api'
import { canUseAdminActions, sessionState } from '@/lib/session'
import { toast } from '@/lib/toast'
import {
  APPROVAL_ACTION_LABELS,
  APPROVAL_STATUS_LABELS,
  formatDateTime,
  formatRelative,
  labelOf,
  payloadEntries,
} from '@/lib/format'
import type { Approval, ApprovalStatus } from '@/types/api'

const APPROVAL_STATUSES: ApprovalStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']
const PAGE_SIZE = 8

const route = useRoute()
const router = useRouter()

const list = ref<Approval[]>([])
const total = ref(0)
const totalPages = ref(0)
const loading = ref(true)
const hasLoaded = ref(false)
const listError = ref('')
const counts = ref<Record<string, number | undefined>>({
  ALL: undefined,
  PENDING: undefined,
  APPROVED: undefined,
  REJECTED: undefined,
  CANCELLED: undefined,
})
const ticketNoById = ref<Record<string, string>>({})
let listSeq = 0

const selected = ref<Approval | null>(null)
const drawerLoading = ref(false)
const drawerError = ref('')
const rawPayloadOpen = ref(false)
let drawerSeq = 0

const decisionOpen = ref(false)
const decisionApproved = ref(true)
const decisionError = ref('')
const decisionSubmitting = ref(false)
const decisionForm = reactive({ decidedBy: '', comment: '' })

const status = computed<ApprovalStatus | ''>(() => {
  const raw = route.query.status
  return typeof raw === 'string' && APPROVAL_STATUSES.includes(raw as ApprovalStatus)
    ? (raw as ApprovalStatus)
    : ''
})
const page = computed(() => {
  const raw = Number(route.query.page)
  return Number.isInteger(raw) && raw >= 0 ? raw : 0
})
const openApprovalNo = computed(() =>
  typeof route.query.open === 'string' ? route.query.open.trim() : '',
)
const drawerOpen = computed(() => Boolean(openApprovalNo.value))
const activeTab = computed(() => status.value || 'ALL')
const canAdmin = computed(() => canUseAdminActions())
const sessionLabel = computed(() => sessionState.current?.label ?? '未登录身份')

const toneMap: Record<ApprovalStatus, string> = {
  PENDING: 'violet',
  APPROVED: 'teal',
  REJECTED: 'red',
  CANCELLED: 'slate',
}

function approvalTone(value: ApprovalStatus): string {
  return toneMap[value] ?? 'slate'
}

const tabs = computed(() => [
  { key: '' as const, label: '全部', count: counts.value.ALL },
  ...APPROVAL_STATUSES.map((item) => ({
    key: item,
    label: APPROVAL_STATUS_LABELS[item],
    count: counts.value[item],
  })),
])

const pageNumbers = computed(() => {
  const pages = totalPages.value
  if (pages <= 0) return []
  const windowSize = 5
  const start = Math.max(0, Math.min(page.value - 2, pages - windowSize))
  const end = Math.min(pages, start + windowSize)
  const result: number[] = []
  for (let index = Math.max(0, start); index < end; index += 1) result.push(index)
  return result
})

const selectedTicketNo = computed(() =>
  selected.value ? ticketNoById.value[selected.value.ticketId] : undefined,
)
const payloadRows = computed(() => payloadEntries(selected.value?.payload))
const formattedPayload = computed(() => {
  const raw = selected.value?.payload
  if (!raw) return ''
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
})

const emptyDescription = computed(() => {
  if (status.value) return `当前没有“${APPROVAL_STATUS_LABELS[status.value]}”状态的审批单。`
  return '还没有审批记录。退款、改单等敏感操作提交后会出现在这里。'
})

watch(
  [status, page],
  () => {
    void loadList()
  },
  { immediate: true },
)

watch(openApprovalNo, (value) => {
  rawPayloadOpen.value = false
  drawerError.value = ''
  if (!value) {
    selected.value = null
    drawerLoading.value = false
    decisionOpen.value = false
    return
  }
  void loadApproval(value)
}, { immediate: true })

watch(drawerOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
})

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && drawerOpen.value && !decisionOpen.value) {
    closeDrawer()
  }
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  void loadCounts()
  void loadTicketMap()
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})

async function loadList(): Promise<void> {
  const seq = ++listSeq
  loading.value = true
  listError.value = ''
  try {
    const result = await api.listApprovals({
      status: status.value || undefined,
      page: page.value,
      size: PAGE_SIZE,
    })
    if (seq !== listSeq) return
    list.value = result.items
    total.value = result.total
    totalPages.value = result.totalPages
    hasLoaded.value = true
    if (result.total > 0 && result.items.length === 0 && page.value > 0) {
      goPage(Math.max(result.totalPages - 1, 0))
    }
  } catch (error) {
    if (seq !== listSeq) return
    list.value = []
    listError.value = errorMessage(error)
    hasLoaded.value = true
  } finally {
    if (seq === listSeq) loading.value = false
  }
}

async function loadCounts(): Promise<void> {
  try {
    const [all, pending, approved, rejected, cancelled] = await Promise.all([
      api.listApprovals({ page: 0, size: 1 }),
      api.listApprovals({ status: 'PENDING', page: 0, size: 1 }),
      api.listApprovals({ status: 'APPROVED', page: 0, size: 1 }),
      api.listApprovals({ status: 'REJECTED', page: 0, size: 1 }),
      api.listApprovals({ status: 'CANCELLED', page: 0, size: 1 }),
    ])
    counts.value = {
      ALL: all.total,
      PENDING: pending.total,
      APPROVED: approved.total,
      REJECTED: rejected.total,
      CANCELLED: cancelled.total,
    }
  } catch {
    // 计数失败不阻塞主列表
  }
}

async function loadTicketMap(): Promise<void> {
  try {
    const result = await api.listTickets({ page: 0, size: 100 })
    const map: Record<string, string> = {}
    for (const ticket of result.items) map[ticket.id] = ticket.ticketNo
    ticketNoById.value = map
  } catch {
    // 关联工单号仅用于跳转，失败时回退显示 ticketId
  }
}

async function loadApproval(approvalNo: string): Promise<void> {
  const seq = ++drawerSeq
  drawerLoading.value = true
  drawerError.value = ''
  try {
    const result = await api.getApproval(approvalNo)
    if (seq !== drawerSeq) return
    selected.value = result
  } catch (error) {
    if (seq !== drawerSeq) return
    selected.value = null
    drawerError.value = errorMessage(error)
  } finally {
    if (seq === drawerSeq) drawerLoading.value = false
  }
}

function refreshAll(): void {
  void loadList()
  void loadCounts()
  void loadTicketMap()
  if (openApprovalNo.value) void loadApproval(openApprovalNo.value)
}

function buildListQuery(extra: Record<string, string> = {}): Record<string, string> {
  const query: Record<string, string> = {}
  if (status.value) query.status = status.value
  if (page.value > 0) query.page = String(page.value)
  return { ...query, ...extra }
}

function setStatus(next: ApprovalStatus | ''): void {
  if (status.value === next && page.value === 0 && !openApprovalNo.value) {
    void loadList()
    return
  }
  void router.replace({ path: '/approvals', query: next ? { status: next } : {} })
}

function goPage(next: number): void {
  const query: Record<string, string> = {}
  if (status.value) query.status = status.value
  if (next > 0) query.page = String(next)
  void router.replace({ path: '/approvals', query })
}

function openApproval(approvalNo: string): void {
  if (openApprovalNo.value === approvalNo) return
  void router.replace({ path: '/approvals', query: buildListQuery({ open: approvalNo }) })
}

function closeDrawer(): void {
  if (!openApprovalNo.value) return
  const query: Record<string, string> = {}
  if (status.value) query.status = status.value
  if (page.value > 0) query.page = String(page.value)
  void router.replace({ path: '/approvals', query })
}

function openDecision(approved: boolean): void {
  if (!selected.value) return
  decisionApproved.value = approved
  decisionForm.decidedBy = sessionState.current?.name || 'local-admin'
  decisionForm.comment = ''
  decisionError.value = ''
  decisionOpen.value = true
}

function closeDecision(): void {
  if (decisionSubmitting.value) return
  decisionOpen.value = false
  decisionError.value = ''
}

async function submitDecision(): Promise<void> {
  if (!selected.value || decisionSubmitting.value) return
  const decidedBy = decisionForm.decidedBy.trim()
  const comment = decisionForm.comment.trim()
  decisionError.value = ''
  if (!decidedBy) {
    decisionError.value = '请填写审批人。'
    return
  }
  if (decidedBy.length > 64) {
    decisionError.value = '审批人不能超过 64 个字符。'
    return
  }
  if (comment.length > 500) {
    decisionError.value = '审批意见不能超过 500 个字符。'
    return
  }

  const approvalNo = selected.value.approvalNo
  decisionSubmitting.value = true
  try {
    const updated = await api.decideApproval(approvalNo, {
      approved: decisionApproved.value,
      decidedBy,
      ...(comment ? { comment } : {}),
    })
    decisionOpen.value = false
    selected.value = updated
    toast.success(
      decisionApproved.value ? '审批已通过' : '审批已驳回',
      `${updated.approvalNo} · ${updated.summary}`,
    )
    void loadList()
    void loadCounts()
    if (openApprovalNo.value === approvalNo) void loadApproval(approvalNo)
  } catch (error) {
    decisionError.value = errorMessage(error)
    void loadList()
    void loadCounts()
    if (openApprovalNo.value === approvalNo) void loadApproval(approvalNo)
  } finally {
    decisionSubmitting.value = false
  }
}

function flowIcon(value: ApprovalStatus) {
  if (value === 'APPROVED') return CircleCheck
  if (value === 'REJECTED') return CircleX
  if (value === 'CANCELLED') return Ban
  return Clock
}
</script>

<template>
  <div class="approvals-view">
    <PageHeader
      title="审批中心"
      subtitle="查看退款、订单修改与数据删除等敏感操作审批；仅 ADMIN 角色可执行通过或驳回决策。"
    >
      <button
        type="button"
        class="icon-btn"
        :disabled="loading"
        aria-label="刷新审批列表"
        title="刷新审批列表"
        @click="refreshAll"
      >
        <RefreshCw :class="{ spin: loading }" />
      </button>
    </PageHeader>

    <section class="panel approval-toolbar" aria-label="按状态筛选审批单">
      <div class="filter-tabs" role="tablist" aria-label="审批状态">
        <button
          v-for="tab in tabs"
          :key="tab.key || 'ALL'"
          type="button"
          role="tab"
          class="filter-tab"
          :class="{ active: activeTab === (tab.key || 'ALL') }"
          :aria-selected="activeTab === (tab.key || 'ALL')"
          @click="setStatus(tab.key)"
        >
          {{ tab.label }}
          <span v-if="tab.count !== undefined" class="count">{{ tab.count }}</span>
        </button>
      </div>
      <p class="toolbar-hint">
        <LockKeyhole :size="14" aria-hidden="true" />
        审批列表与详情对客服开放，通过 / 驳回仅管理员可执行
      </p>
    </section>

    <section class="panel approvals-panel" aria-label="审批单列表">
      <div v-if="listError" role="alert">
        <EmptyState :icon="AlertCircle" title="审批列表加载失败" :description="listError">
          <button type="button" class="btn btn-secondary" @click="loadList">
            <RefreshCw />
            重试
          </button>
        </EmptyState>
      </div>

      <div v-else-if="!hasLoaded && loading" class="skeleton-rows" aria-busy="true">
        <div v-for="index in 5" :key="index" class="skeleton-row">
          <div class="skeleton sk-line" style="width: 26%" />
          <div class="skeleton sk-pill" />
          <div class="skeleton sk-line" style="width: 18%" />
          <div class="skeleton sk-pill short" />
          <div class="skeleton sk-line" style="width: 14%" />
        </div>
      </div>

      <EmptyState
        v-else-if="!list.length"
        :icon="ShieldCheck"
        title="没有符合条件的审批单"
        :description="emptyDescription"
      >
        <button
          v-if="status"
          type="button"
          class="btn btn-secondary"
          @click="setStatus('')"
        >
          查看全部审批
        </button>
      </EmptyState>

      <template v-else>
        <div class="table-wrap approvals-table-wrap" :class="{ 'is-refreshing': loading }">
          <table class="data-table approvals-table">
            <thead>
              <tr>
                <th>审批单 / 摘要</th>
                <th>动作类型</th>
                <th>申请方 / 时间</th>
                <th>状态</th>
                <th>审批人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="approval in list"
                :key="approval.id"
                class="clickable approval-row"
                :class="[
                  `row-${approval.status.toLowerCase()}`,
                  { 'is-selected': openApprovalNo === approval.approvalNo },
                ]"
                @click="openApproval(approval.approvalNo)"
              >
                <td>
                  <button
                    type="button"
                    class="approval-link mono"
                    @click.stop="openApproval(approval.approvalNo)"
                  >
                    {{ approval.approvalNo }}
                  </button>
                  <p class="approval-summary">{{ approval.summary }}</p>
                </td>
                <td>
                  <TonePill tone="slate" small>
                    {{ labelOf(APPROVAL_ACTION_LABELS, approval.actionType) }}
                  </TonePill>
                </td>
                <td>
                  <div class="applicant-cell">
                    <span class="applicant-name">{{ approval.requestedBy }}</span>
                    <span class="applicant-time" :title="formatDateTime(approval.requestedAt)">
                      {{ formatRelative(approval.requestedAt) }}
                    </span>
                  </div>
                </td>
                <td>
                  <TonePill :tone="approvalTone(approval.status)" dot>
                    {{ APPROVAL_STATUS_LABELS[approval.status] }}
                  </TonePill>
                </td>
                <td class="decider-cell">
                  <template v-if="approval.decidedBy">
                    <span class="decider-name">{{ approval.decidedBy }}</span>
                    <span v-if="approval.decidedAt" class="decider-time">{{ formatDateTime(approval.decidedAt) }}</span>
                  </template>
                  <span v-else class="decider-empty">—</span>
                </td>
                <td>
                  <button
                    type="button"
                    class="btn btn-sm btn-secondary view-btn"
                    @click.stop="openApproval(approval.approvalNo)"
                  >
                    查看
                    <ArrowUpRight />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer class="pagination">
          <p class="pagination-info">
            共 <b>{{ total }}</b> 条审批单，第 {{ page + 1 }} / {{ Math.max(totalPages, 1) }} 页
          </p>
          <div class="pagination-controls">
            <button
              type="button"
              class="page-btn"
              :disabled="page <= 0 || loading"
              aria-label="上一页"
              @click="goPage(page - 1)"
            >
              <ChevronLeft />
            </button>
            <button
              v-for="item in pageNumbers"
              :key="item"
              type="button"
              class="page-btn"
              :class="{ active: item === page }"
              :aria-current="item === page ? 'page' : undefined"
              @click="goPage(item)"
            >
              {{ item + 1 }}
            </button>
            <button
              type="button"
              class="page-btn"
              :disabled="page + 1 >= totalPages || loading"
              aria-label="下一页"
              @click="goPage(page + 1)"
            >
              <ChevronRight />
            </button>
          </div>
        </footer>
      </template>
    </section>

    <Teleport to="body">
      <Transition name="drawer">
        <div v-if="drawerOpen" class="drawer-layer">
          <div class="drawer-backdrop" aria-hidden="true" @click="closeDrawer" />
          <aside
            class="drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label="审批详情"
          >
            <header class="drawer-head">
              <div class="drawer-head-copy">
                <p class="drawer-kicker">审批详情</p>
                <h2 class="drawer-title">{{ selected?.summary || openApprovalNo }}</h2>
                <div class="drawer-head-meta">
                  <span class="mono">{{ openApprovalNo }}</span>
                  <TonePill v-if="selected" :tone="approvalTone(selected.status)" dot small>
                    {{ APPROVAL_STATUS_LABELS[selected.status] }}
                  </TonePill>
                </div>
              </div>
              <button type="button" class="icon-btn" aria-label="关闭审批详情" @click="closeDrawer">
                <X />
              </button>
            </header>

            <div class="drawer-body">
              <LoadingBlock v-if="drawerLoading && !selected" label="正在加载审批详情…" />

              <EmptyState
                v-else-if="drawerError && !selected"
                :icon="AlertCircle"
                title="无法打开审批单"
                :description="drawerError"
              >
                <button type="button" class="btn btn-secondary" @click="closeDrawer">关闭</button>
              </EmptyState>

              <template v-else-if="selected">
                <div v-if="drawerError" class="alert alert-warn" role="alert">
                  <AlertCircle />
                  <span>{{ drawerError }}</span>
                </div>

                <section class="drawer-summary-card" :class="`tone-${approvalTone(selected.status)}`">
                  <div class="drawer-summary-top">
                    <TonePill :tone="approvalTone(selected.status)" dot>
                      {{ APPROVAL_STATUS_LABELS[selected.status] }}
                    </TonePill>
                    <TonePill tone="orange" small>
                      {{ labelOf(APPROVAL_ACTION_LABELS, selected.actionType) }}
                    </TonePill>
                  </div>
                  <p class="drawer-summary-text">{{ selected.summary }}</p>
                  <dl class="drawer-facts">
                    <div>
                      <dt>申请方</dt>
                      <dd>{{ selected.requestedBy }}</dd>
                    </div>
                    <div>
                      <dt>申请时间</dt>
                      <dd class="tnum">{{ formatDateTime(selected.requestedAt) }}</dd>
                    </div>
                    <div>
                      <dt>关联工单</dt>
                      <dd>
                        <RouterLink
                          v-if="selectedTicketNo"
                          class="inline-link"
                          :to="`/tickets/${encodeURIComponent(selectedTicketNo)}`"
                          @click="closeDrawer"
                        >
                          {{ selectedTicketNo }}
                          <ArrowUpRight :size="13" />
                        </RouterLink>
                        <span v-else class="mono">{{ selected.ticketId }}</span>
                      </dd>
                    </div>
                    <div>
                      <dt>会话 ID</dt>
                      <dd class="mono truncate" :title="selected.conversationId">
                        {{ selected.conversationId }}
                      </dd>
                    </div>
                    <template v-if="selected.decidedBy">
                      <div>
                        <dt>审批人</dt>
                        <dd>{{ selected.decidedBy }}</dd>
                      </div>
                      <div>
                        <dt>审批时间</dt>
                        <dd class="tnum">{{ formatDateTime(selected.decidedAt) }}</dd>
                      </div>
                    </template>
                  </dl>
                  <div v-if="selected.status !== 'PENDING' && selected.comment" class="drawer-comment">
                    <span>审批意见</span>
                    <p>{{ selected.comment }}</p>
                  </div>
                </section>

                <section class="drawer-section">
                  <div class="section-head">
                    <h3>审批载荷</h3>
                    <span class="section-note">payload 为 JSON 字符串，已解析展示</span>
                  </div>
                  <div v-if="payloadRows.length" class="payload-grid">
                    <div
                      v-for="row in payloadRows"
                      :key="row.key"
                      class="payload-row"
                      :class="{ wide: row.value.length > 28 }"
                    >
                      <span class="payload-key mono">{{ row.key }}</span>
                      <span class="payload-value">{{ row.value }}</span>
                    </div>
                  </div>
                  <p v-else class="payload-empty">载荷不是合法的 JSON 对象，可查看原始字符串。</p>
                  <button
                    type="button"
                    class="raw-toggle"
                    :aria-expanded="rawPayloadOpen"
                    @click="rawPayloadOpen = !rawPayloadOpen"
                  >
                    {{ rawPayloadOpen ? '收起原始 JSON' : '查看原始 JSON' }}
                    <ChevronDown :size="14" :class="{ rotated: rawPayloadOpen }" />
                  </button>
                  <pre v-if="rawPayloadOpen" class="raw-json mono">{{ formattedPayload }}</pre>
                </section>

                <section class="drawer-section">
                  <h3 class="section-h">处理进度</h3>
                  <ol class="flow-list">
                    <li class="flow-step done">
                      <span class="flow-dot"><Check :size="12" /></span>
                      <div>
                        <p>提交审批申请</p>
                        <small>{{ selected.requestedBy }} · {{ formatDateTime(selected.requestedAt) }}</small>
                      </div>
                    </li>
                    <li
                      class="flow-step"
                      :class="
                        selected.status === 'PENDING'
                          ? 'current'
                          : selected.status === 'CANCELLED'
                            ? 'cancelled'
                            : selected.status === 'APPROVED'
                              ? 'done'
                              : 'rejected'
                      "
                    >
                      <span class="flow-dot">
                        <component :is="flowIcon(selected.status)" :size="12" />
                      </span>
                      <div>
                        <p v-if="selected.status === 'PENDING'">等待管理员决策</p>
                        <p v-else-if="selected.status === 'APPROVED'">管理员通过审批</p>
                        <p v-else-if="selected.status === 'REJECTED'">管理员驳回审批</p>
                        <p v-else>审批已取消</p>
                        <small v-if="selected.status !== 'PENDING'">
                          {{ selected.decidedBy || '系统' }} · {{ formatDateTime(selected.decidedAt) }}
                        </small>
                        <small v-else>仅 ADMIN 角色可执行通过或驳回操作</small>
                      </div>
                    </li>
                  </ol>
                </section>
              </template>
            </div>

            <footer v-if="selected && selected.status === 'PENDING'" class="drawer-foot">
              <template v-if="canAdmin">
                <button
                  type="button"
                  class="btn btn-outline-danger drawer-action"
                  @click="openDecision(false)"
                >
                  <XCircle />
                  驳回申请
                </button>
                <button
                  type="button"
                  class="btn btn-primary drawer-action"
                  @click="openDecision(true)"
                >
                  <CheckCircle2 />
                  通过申请
                </button>
              </template>
              <div v-else class="drawer-locked">
                <LockKeyhole :size="16" aria-hidden="true" />
                <div>
                  <p>当前身份为{{ sessionLabel }}，仅管理员可执行审批决策。</p>
                  <RouterLink to="/login" class="inline-link" @click="closeDrawer">
                    切换为管理员身份
                    <ArrowRight :size="13" />
                  </RouterLink>
                </div>
              </div>
            </footer>
            <footer v-else-if="selected" class="drawer-foot is-closed">
              <span class="drawer-closed-note">
                <component :is="flowIcon(selected.status)" :size="15" />
                该审批单状态为“{{ APPROVAL_STATUS_LABELS[selected.status] }}”，不可再次决策。
              </span>
            </footer>
          </aside>
        </div>
      </Transition>
    </Teleport>

    <ModalShell
      v-if="decisionOpen && selected"
      :title="decisionApproved ? '通过审批申请' : '驳回审批申请'"
      :subtitle="`${selected.approvalNo} · ${selected.summary}`"
      size="md"
      @close="closeDecision"
    >
      <form id="decision-form" class="decision-form" novalidate @submit.prevent="submitDecision">
        <div class="decision-impact" :class="decisionApproved ? 'is-approve' : 'is-reject'">
          <component :is="decisionApproved ? CheckCircle2 : XCircle" :size="20" aria-hidden="true" />
          <div>
            <p class="decision-impact-title">
              {{ decisionApproved ? '通过后将立即执行退款' : '驳回后不执行退款' }}
            </p>
            <p v-if="decisionApproved">
              退款单置为已通过，订单状态改为“退款处理中”，工单流转为“已解决”并写入系统消息，同时记录状态流转轨迹。
            </p>
            <p v-else>
              订单状态保持不变，工单回到“处理中”，并写入系统消息与状态流转轨迹。
            </p>
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="decision-by">
            审批人 <span class="req">*</span>
          </label>
          <input
            id="decision-by"
            v-model="decisionForm.decidedBy"
            class="input"
            :class="{ 'input-invalid': Boolean(decisionError && !decisionForm.decidedBy.trim()) }"
            type="text"
            maxlength="64"
            placeholder="请输入审批人姓名或账号"
            autocomplete="off"
            @input="decisionError = ''"
          />
          <span class="field-hint">
            decidedBy 必须随请求显式提交，后端不会自动取当前登录身份。
          </span>
        </div>

        <div class="field">
          <div class="label-row">
            <label class="field-label" for="decision-comment">审批意见（可选）</label>
            <span class="counter">{{ decisionForm.comment.length }} / 500</span>
          </div>
          <textarea
            id="decision-comment"
            v-model="decisionForm.comment"
            class="textarea"
            rows="3"
            maxlength="500"
            :placeholder="
              decisionApproved
                ? '例如：符合 7 天无理由退货，同意退款'
                : '例如：已超过无理由退货期，驳回申请'
            "
            @input="decisionError = ''"
          />
          <span class="field-hint">
            {{ decisionApproved ? '审批意见会写入审批单并随系统消息展示。' : '审批意见会写入 resolution 与系统消息；未填写时以“未填写意见”记录。' }}
          </span>
        </div>

        <div v-if="decisionError" class="alert alert-danger" role="alert">
          <AlertCircle />
          <span>{{ decisionError }}</span>
        </div>
      </form>

      <template #footer>
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="decisionSubmitting"
          @click="closeDecision"
        >
          取消
        </button>
        <button
          type="submit"
          form="decision-form"
          class="btn"
          :class="decisionApproved ? 'btn-primary' : 'btn-danger'"
          :disabled="decisionSubmitting"
        >
          <LoaderCircle v-if="decisionSubmitting" class="spin" />
          {{ decisionSubmitting ? '提交中…' : decisionApproved ? '确认通过' : '确认驳回' }}
        </button>
      </template>
    </ModalShell>
  </div>
</template>

<style scoped>
.approval-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
  flex-wrap: wrap;
  padding: 12px 14px;
  margin-bottom: 16px;
}

.approval-toolbar .filter-tabs {
  flex: 1 1 520px;
}

.toolbar-hint {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-right: 6px;
  font-size: 12px;
  color: var(--text-3);
}

.toolbar-hint svg {
  flex: none;
}

.approvals-panel {
  overflow: hidden;
}

.skeleton-rows {
  display: flex;
  flex-direction: column;
}

.skeleton-row {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 20px 22px;
  border-bottom: 1px solid var(--line);
}

.skeleton-row:last-child {
  border-bottom: none;
}

.sk-line {
  height: 13px;
}
.sk-pill {
  width: 78px;
  height: 22px;
  border-radius: 999px;
}
.sk-pill.short {
  width: 54px;
}

.approvals-table-wrap {
  transition: opacity 0.15s ease;
}

.approvals-table-wrap.is-refreshing {
  opacity: 0.55;
  pointer-events: none;
}

.approvals-table {
  min-width: 940px;
}

.approvals-table th:first-child,
.approvals-table td:first-child {
  padding-left: 22px;
}

.approvals-table th:last-child,
.approvals-table td:last-child {
  padding-right: 22px;
}

.approval-row td:first-child {
  box-shadow: inset 3px 0 0 transparent;
}

.approval-row.row-pending td:first-child {
  box-shadow: inset 3px 0 0 var(--violet);
}

.approval-row.is-selected {
  background: #f6f9fe;
}

.approval-link {
  padding: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--blue-ink);
  font-size: 11.5px;
  font-weight: 600;
}

.approval-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.approval-summary {
  margin-top: 3px;
  max-width: 380px;
  font-size: 13.5px;
  font-weight: 650;
  line-height: 1.45;
  color: var(--ink-900);
}

.applicant-cell,
.decider-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.applicant-name,
.decider-name {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--ink-900);
}

.applicant-time,
.decider-time {
  font-size: 11.5px;
  color: var(--text-3);
  white-space: nowrap;
}

.decider-empty {
  color: var(--text-3);
}

.view-btn {
  min-height: 30px;
  padding: 0 9px;
}

/* Drawer */
.drawer-layer {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: flex;
  justify-content: flex-end;
}

.drawer-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(7, 18, 32, 0.52);
  backdrop-filter: blur(2px);
}

.drawer-panel {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: min(568px, 100vw);
  height: 100%;
  background: var(--surface);
  box-shadow: var(--shadow-lg);
  outline: none;
}

.drawer-enter-active,
.drawer-leave-active {
  transition: opacity 0.2s ease;
}

.drawer-enter-active .drawer-panel,
.drawer-leave-active .drawer-panel {
  transition: transform 0.26s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
}

.drawer-enter-from .drawer-panel,
.drawer-leave-to .drawer-panel {
  transform: translateX(28px);
}

.drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 20px 22px 16px;
  border-bottom: 1px solid var(--line);
}

.drawer-head-copy {
  min-width: 0;
}

.drawer-kicker {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--text-3);
}

.drawer-title {
  margin-top: 5px;
  font-size: 20px;
  font-weight: 750;
  line-height: 1.35;
  letter-spacing: -0.025em;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.drawer-head-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
  font-size: 11.5px;
  color: var(--text-3);
}

.drawer-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 18px;
  padding: 18px 22px 24px;
  overflow-y: auto;
}

.drawer-summary-card {
  padding: 15px 16px 16px;
  border: 1px solid var(--line);
  border-top-width: 3px;
  border-radius: 13px;
  background: var(--surface-2);
}

.drawer-summary-card.tone-violet {
  border-top-color: var(--violet);
}
.drawer-summary-card.tone-teal {
  border-top-color: var(--teal);
}
.drawer-summary-card.tone-red {
  border-top-color: var(--red);
}
.drawer-summary-card.tone-slate {
  border-top-color: #7b8da1;
}

.drawer-summary-top {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.drawer-summary-text {
  margin-top: 10px;
  font-size: 16px;
  font-weight: 750;
  line-height: 1.45;
  letter-spacing: -0.015em;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.drawer-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 11px 16px;
  margin-top: 14px;
  padding-top: 13px;
  border-top: 1px solid var(--line);
}

.drawer-facts > div {
  min-width: 0;
}

.drawer-facts dt {
  font-size: 11px;
  color: var(--text-3);
}

.drawer-facts dd {
  margin-top: 2px;
  font-size: 12.5px;
  font-weight: 650;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.drawer-facts dd.mono {
  font-size: 11px;
  font-weight: 500;
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.inline-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  border-radius: 5px;
  color: var(--blue-ink);
  font-weight: 650;
  font-size: inherit;
}

.inline-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.drawer-comment {
  margin-top: 13px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.drawer-comment span {
  font-size: 11.5px;
  color: var(--text-3);
}

.drawer-comment p {
  margin-top: 3px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text);
  overflow-wrap: anywhere;
}

.drawer-section {
  min-width: 0;
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.section-head h3,
.section-h {
  font-size: 14px;
  font-weight: 750;
  color: var(--ink-900);
  letter-spacing: -0.015em;
}

.section-note {
  font-size: 11.5px;
  color: var(--text-3);
}

.payload-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 10px;
}

.payload-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--surface);
}

.payload-row.wide {
  grid-column: 1 / -1;
}

.payload-key {
  font-size: 10.5px;
  color: var(--text-3);
}

.payload-value {
  font-size: 12.5px;
  font-weight: 650;
  line-height: 1.5;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.payload-empty {
  margin-top: 8px;
  font-size: 12.5px;
  color: var(--text-2);
}

.raw-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 10px;
  padding: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--blue-ink);
  font-size: 12px;
  font-weight: 650;
}

.raw-toggle:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.raw-toggle svg {
  transition: transform 0.15s ease;
}

.raw-toggle svg.rotated {
  transform: rotate(180deg);
}

.raw-json {
  margin: 8px 0 0;
  padding: 12px;
  max-height: 260px;
  border-radius: 10px;
  background: var(--ink-900);
  color: #d9e8fb;
  font-size: 11.5px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
  overflow: auto;
}

.flow-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 11px;
}

.flow-step {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.flow-step:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 10.5px;
  top: 24px;
  bottom: -14px;
  width: 1px;
  background: var(--line-strong);
}

.flow-dot {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--surface-3);
  color: var(--text-3);
  flex: none;
}

.flow-step.done .flow-dot {
  background: var(--teal-soft);
  color: var(--teal-ink);
}
.flow-step.current .flow-dot {
  background: var(--violet-soft);
  color: var(--violet-ink);
}
.flow-step.rejected .flow-dot {
  background: var(--red-soft);
  color: var(--red-ink);
}
.flow-step.cancelled .flow-dot {
  background: var(--slate-soft);
  color: var(--slate-ink);
}

.flow-step p {
  font-size: 13px;
  font-weight: 650;
  color: var(--ink-900);
}

.flow-step small {
  display: block;
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--text-3);
}

.drawer-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
  padding: 14px 22px 18px;
  border-top: 1px solid var(--line);
  background: var(--surface-2);
}

.drawer-action {
  flex: 1 1 180px;
}

.drawer-locked {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--text-2);
}

.drawer-locked svg {
  margin-top: 2px;
  flex: none;
  color: var(--text-3);
}

.drawer-locked p {
  margin-bottom: 3px;
}

.drawer-foot.is-closed {
  justify-content: flex-start;
}

.drawer-closed-note {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-2);
}

.decision-form {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.decision-impact {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 13px;
  border-radius: 11px;
  font-size: 12.5px;
  line-height: 1.6;
}

.decision-impact > svg {
  margin-top: 1px;
  flex: none;
}

.decision-impact.is-approve {
  background: var(--teal-soft);
  color: var(--teal-ink);
}

.decision-impact.is-reject {
  background: var(--red-soft);
  color: var(--red-ink);
}

.decision-impact-title {
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 2px;
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

@media (max-width: 640px) {
  .drawer-facts,
  .payload-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .drawer-head,
  .drawer-body,
  .drawer-foot {
    padding-left: 16px;
    padding-right: 16px;
  }
}
</style>
