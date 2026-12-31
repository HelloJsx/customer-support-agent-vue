<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Gauge,
  MessagesSquare,
  PackageSearch,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Zap,
} from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import IsobarLines from '@/components/IsobarLines.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import PriorityTag from '@/components/PriorityTag.vue'
import TonePill from '@/components/TonePill.vue'
import EmptyState from '@/components/EmptyState.vue'
import CreateTicketModal from '@/components/CreateTicketModal.vue'
import { api, errorMessage } from '@/lib/api'
import { canUseAdminActions } from '@/lib/session'
import { toast } from '@/lib/toast'
import {
  APPROVAL_ACTION_LABELS,
  INTENT_LABELS,
  TICKET_STATUSES,
  TICKET_STATUS_LABELS,
  formatCompact,
  formatCost,
  formatDateTime,
  formatNumber,
  formatRelative,
  formatTime,
  labelOf,
} from '@/lib/format'
import type { Approval, Ticket, TicketStats, TicketStatus, UsageSummary } from '@/types/api'

const router = useRouter()

const loading = ref(true)
const refreshing = ref(false)
const loadError = ref('')
const stats = ref<TicketStats | null>(null)
const recentTickets = ref<Ticket[]>([])
const pendingApprovals = ref<Approval[]>([])
const pendingTotal = ref(0)
const usage = ref<UsageSummary | null>(null)
const lastUpdated = ref<Date | null>(null)
const showCreate = ref(false)

const canAdmin = computed(() => canUseAdminActions())
const todayLabel = computed(() =>
  new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date()),
)

const attentionCount = computed(() => {
  if (!stats.value) return 0
  return stats.value.PENDING + stats.value.WAITING_APPROVAL + stats.value.ESCALATED
})

const laneTone: Record<TicketStatus, string> = {
  PENDING: '#e7a21b',
  IN_PROGRESS: '#5c9ff5',
  WAITING_APPROVAL: '#a58ef0',
  ESCALATED: '#f06b6b',
  RESOLVED: '#52cdb9',
  CLOSED: '#8fa3b8',
}

const lanes = computed(() => {
  const total = stats.value?.TOTAL ?? 0
  return TICKET_STATUSES.map((status) => {
    const count = stats.value?.[status] ?? 0
    const share = total > 0 ? Math.round((count / total) * 100) : 0
    return {
      status,
      label: TICKET_STATUS_LABELS[status],
      count,
      share,
      width: count > 0 ? `${Math.max((count / Math.max(total, 1)) * 100, 5)}%` : '0%',
      terminal: status === 'RESOLVED' || status === 'CLOSED',
      dot: laneTone[status],
    }
  })
})

async function load(silent = false): Promise<void> {
  if (silent) refreshing.value = true
  else loading.value = true
  loadError.value = ''
  const now = new Date()
  const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  // 核心数据（工单/审批）失败才判定总览不可用；用量属于附属信息，失败时保留旧值，不拖垮整页。
  const [core, usageResult] = await Promise.allSettled([
    Promise.all([
      api.getTicketStats(),
      api.listTickets({ page: 0, size: 6 }),
      api.listApprovals({ status: 'PENDING', page: 0, size: 3 }),
    ]),
    api.getUsageSummary({ from: from.toISOString(), to: now.toISOString() }),
  ])
  if (core.status === 'fulfilled') {
    const [statsRes, ticketsRes, approvalsRes] = core.value
    stats.value = statsRes
    recentTickets.value = ticketsRes.items
    pendingApprovals.value = approvalsRes.items
    pendingTotal.value = approvalsRes.total
    lastUpdated.value = new Date()
  } else if (silent) {
    toast.error('刷新失败', errorMessage(core.reason))
  } else {
    loadError.value = errorMessage(core.reason)
  }
  if (usageResult.status === 'fulfilled') usage.value = usageResult.value
  loading.value = false
  refreshing.value = false
}

function goTicket(ticketNo: string): void {
  void router.push(`/tickets/${encodeURIComponent(ticketNo)}`)
}

function onCreated(ticket: Ticket): void {
  showCreate.value = false
  toast.success('工单已创建', `${ticket.ticketNo} · ${ticket.subject}`)
  void router.push(`/tickets/${encodeURIComponent(ticket.ticketNo)}`)
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="dashboard">
    <PageHeader
      title="调度总览"
      :subtitle="`${todayLabel}。掌握工单流量、审批积压与智能服务运行状况。`"
    >
      <button
        type="button"
        class="icon-btn"
        :disabled="refreshing || loading"
        aria-label="刷新总览数据"
        title="刷新数据"
        @click="load(true)"
      >
        <RefreshCw :class="{ spin: refreshing }" />
      </button>
      <button type="button" class="btn btn-primary" @click="showCreate = true">
        <Plus />
        新建工单
      </button>
    </PageHeader>

    <section v-if="loadError && !stats" class="panel">
      <EmptyState
        :icon="AlertTriangle"
        title="总览数据加载失败"
        :description="loadError"
      >
        <button type="button" class="btn btn-secondary" @click="load()">
          <RefreshCw />
          重新加载
        </button>
      </EmptyState>
    </section>

    <div v-else-if="loading && !stats" class="dash-grid" aria-busy="true">
      <div class="skeleton hero-skeleton" />
      <div class="skeleton card-skeleton" />
      <div class="skeleton card-skeleton tall" />
      <div class="ops-column">
        <div class="skeleton ops-skeleton" />
        <div class="skeleton ops-skeleton" />
      </div>
    </div>

    <template v-else>
      <div class="dash-grid">
        <section class="dispatch-hero" aria-labelledby="dispatch-title">
          <IsobarLines class="hero-art" />
          <div class="hero-inner">
            <div class="hero-top">
              <p id="dispatch-title" class="hero-label">
                <i class="live-dot" aria-hidden="true" />
                工单态势
              </p>
              <span class="hero-updated">
                {{ lastUpdated ? `更新于 ${formatTime(lastUpdated.toISOString())}` : '' }}
              </span>
            </div>

            <div class="hero-figure-row">
              <div class="hero-figure">
                <span class="hero-number">{{ stats?.TOTAL ?? 0 }}</span>
                <span class="hero-unit">张工单</span>
              </div>
              <div class="hero-side">
                <span class="hero-side-badge">
                  <AlertTriangle :size="14" aria-hidden="true" />
                  需人工介入 {{ attentionCount }} 张
                </span>
                <p class="hero-side-note">待处理、待审批与已升级工单合计</p>
              </div>
            </div>

            <div class="lane-grid">
              <RouterLink
                v-for="lane in lanes"
                :key="lane.status"
                :to="{ path: '/tickets', query: { status: lane.status } }"
                class="lane"
                :class="{ terminal: lane.terminal }"
                :aria-label="`查看${lane.label}工单，共 ${lane.count} 张`"
              >
                <div class="lane-head">
                  <span class="lane-name">
                    <i class="lane-dot" :style="{ background: lane.dot }" aria-hidden="true" />
                    {{ lane.label }}
                  </span>
                  <span class="lane-count">
                    {{ lane.count }}
                    <small>{{ lane.share }}%</small>
                  </span>
                </div>
                <div class="lane-track" aria-hidden="true">
                  <span class="lane-fill" :style="{ width: lane.width }" />
                </div>
              </RouterLink>
            </div>

            <div class="hero-foot">
              <span>条形长度表示该状态占全部工单的比例</span>
              <span>点击任一状态查看对应工单</span>
            </div>
          </div>
        </section>

        <section class="panel approval-panel" aria-labelledby="approval-title">
          <header class="panel-head is-bordered">
            <div>
              <h2 id="approval-title" class="panel-title">
                <ShieldCheck />
                待审批
              </h2>
              <p class="panel-sub">敏感操作需管理员决策后执行</p>
            </div>
            <TonePill tone="violet" small>{{ pendingTotal }} 条待处理</TonePill>
          </header>

          <div class="approval-body">
            <EmptyState
              v-if="!pendingApprovals.length"
              :icon="ShieldCheck"
              title="审批队列已清空"
              description="新的退款等敏感操作申请会出现在这里。"
            />
            <RouterLink
              v-for="approval in pendingApprovals"
              v-else
              :key="approval.id"
              class="approval-item"
              :to="{ path: '/approvals', query: { open: approval.approvalNo } }"
            >
              <div class="approval-item-top">
                <span class="mono approval-no">{{ approval.approvalNo }}</span>
                <span class="approval-time" :title="formatDateTime(approval.requestedAt)">
                  {{ formatRelative(approval.requestedAt) }}
                </span>
              </div>
              <p class="approval-summary">{{ approval.summary }}</p>
              <div class="approval-item-foot">
                <TonePill tone="orange" small>
                  {{ labelOf(APPROVAL_ACTION_LABELS, approval.actionType) }}
                </TonePill>
                <span class="approval-requester">申请方 {{ approval.requestedBy }}</span>
                <ArrowUpRight :size="15" class="approval-go" aria-hidden="true" />
              </div>
            </RouterLink>
          </div>

          <footer class="approval-foot">
            <RouterLink :to="{ path: '/approvals', query: { status: 'PENDING' } }" class="text-link">
              查看全部待审批
              <ArrowRight :size="14" />
            </RouterLink>
            <span v-if="!canAdmin" class="approval-role-hint">当前为客服身份，审批决策需管理员</span>
          </footer>
        </section>

        <section class="panel recent-panel" aria-labelledby="recent-title">
          <header class="panel-head is-bordered">
            <div>
              <h2 id="recent-title" class="panel-title">最近工单</h2>
              <p class="panel-sub">按创建时间倒序，共显示最近 {{ recentTickets.length }} 条</p>
            </div>
            <RouterLink to="/tickets" class="text-link">
              查看全部
              <ArrowRight :size="14" />
            </RouterLink>
          </header>

          <div v-if="!recentTickets.length" class="recent-empty">
            <EmptyState
              title="还没有工单"
              description="从对话或手动登记创建第一张工单后，会显示在这里。"
            >
              <button type="button" class="btn btn-primary btn-sm" @click="showCreate = true">
                <Plus />
                新建工单
              </button>
            </EmptyState>
          </div>
          <div v-else class="table-wrap">
            <table class="data-table dash-table">
              <thead>
                <tr>
                  <th>工单</th>
                  <th>状态</th>
                  <th>优先级</th>
                  <th>处理人</th>
                  <th>更新时间</th>
                  <th><span class="sr-only">查看</span></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="ticket in recentTickets"
                  :key="ticket.id"
                  class="clickable"
                  @click="goTicket(ticket.ticketNo)"
                >
                  <td>
                    <RouterLink
                      class="ticket-cell"
                      :to="`/tickets/${encodeURIComponent(ticket.ticketNo)}`"
                      @click.stop
                    >
                      <span class="ticket-no mono">{{ ticket.ticketNo }}</span>
                      <span class="ticket-subject">{{ ticket.subject }}</span>
                      <span class="ticket-meta">
                        {{ ticket.customerNo }} / {{ INTENT_LABELS[ticket.intent] ?? ticket.intent }}
                      </span>
                    </RouterLink>
                  </td>
                  <td><StatusBadge :status="ticket.status" small /></td>
                  <td><PriorityTag :priority="ticket.priority" /></td>
                  <td class="assignee-cell">
                    <template v-if="ticket.humanHandled">
                      <span class="human-flag">人工</span>{{ ticket.handledBy || ticket.assignee || '接管中' }}
                    </template>
                    <template v-else>{{ ticket.assignee || '未分配' }}</template>
                  </td>
                  <td class="time-cell" :title="formatDateTime(ticket.updatedAt)">
                    {{ formatRelative(ticket.updatedAt) }}
                  </td>
                  <td class="arrow-cell">
                    <ChevronRight :size="16" aria-hidden="true" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <div class="ops-column">
          <section class="panel ops-card" aria-labelledby="usage-mini-title">
            <header class="panel-head">
              <div>
                <h2 id="usage-mini-title" class="panel-title">
                  <Gauge />
                  近 7 天智能用量
                </h2>
                <p class="panel-sub">真实 LLM 调用与预估成本</p>
              </div>
              <RouterLink to="/usage" class="mini-link">
                明细
                <ArrowUpRight :size="14" />
              </RouterLink>
            </header>
            <div class="usage-mini-body">
              <div class="usage-primary">
                <span class="usage-primary-value">{{ formatNumber(usage?.totalTokens ?? 0) }}</span>
                <span class="usage-primary-label">总 Token</span>
              </div>
              <dl class="usage-rows">
                <div>
                  <dt>调用次数</dt>
                  <dd class="tnum">{{ formatNumber(usage?.calls ?? 0) }} 次</dd>
                </div>
                <div>
                  <dt>输入 / 输出 Token</dt>
                  <dd class="tnum">
                    {{ formatCompact(usage?.inputTokens ?? 0) }} / {{ formatCompact(usage?.outputTokens ?? 0) }}
                  </dd>
                </div>
                <div>
                  <dt>预估成本</dt>
                  <dd class="tnum">{{ formatCost(usage?.estimatedCost ?? 0) }}</dd>
                </div>
              </dl>
              <p v-if="!usage || usage.calls === 0" class="usage-empty-note">
                暂无调用记录：确定性模式（AI_ENABLED=false）不会产生用量。
              </p>
            </div>
          </section>

          <section class="panel ops-card" aria-labelledby="shortcut-title">
            <header class="panel-head">
              <div>
                <h2 id="shortcut-title" class="panel-title">
                  <Zap />
                  快捷入口
                </h2>
              </div>
            </header>
            <div class="shortcut-grid">
              <button type="button" class="shortcut" @click="showCreate = true">
                <span class="shortcut-icon is-orange"><Plus :size="17" /></span>
                <span class="shortcut-copy">
                  <b>新建工单</b>
                  <small>手动登记客户问题</small>
                </span>
              </button>
              <RouterLink to="/orders" class="shortcut">
                <span class="shortcut-icon is-blue"><PackageSearch :size="17" /></span>
                <span class="shortcut-copy">
                  <b>订单查询</b>
                  <small>订单详情与物流进展</small>
                </span>
              </RouterLink>
              <RouterLink to="/knowledge" class="shortcut">
                <span class="shortcut-icon is-teal"><Search :size="17" /></span>
                <span class="shortcut-copy">
                  <b>知识检索</b>
                  <small>带来源的知识片段</small>
                </span>
              </RouterLink>
              <RouterLink to="/conversations" class="shortcut">
                <span class="shortcut-icon is-violet"><MessagesSquare :size="17" /></span>
                <span class="shortcut-copy">
                  <b>会话档案</b>
                  <small>消息历史与短期记忆</small>
                </span>
              </RouterLink>
            </div>
          </section>
        </div>
      </div>
    </template>

    <CreateTicketModal v-if="showCreate" @close="showCreate = false" @created="onCreated" />
  </div>
</template>

<style scoped>
.dash-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.72fr) minmax(310px, 1fr);
  gap: 18px;
  align-items: start;
}

.dispatch-hero {
  position: relative;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background:
    radial-gradient(520px 320px at 100% 0%, rgba(48, 111, 187, 0.38), transparent 68%),
    linear-gradient(150deg, #0b1c30 0%, #0e2035 52%, #163553 100%);
  color: #fff;
  box-shadow: var(--shadow-md);
}

.hero-art {
  color: #8fc1ff;
  opacity: 0.6;
}

.hero-inner {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 22px 24px 18px;
}

.hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.hero-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 650;
  color: rgba(255, 255, 255, 0.82);
}

.live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--signal);
  box-shadow: 0 0 0 4px rgba(237, 91, 43, 0.22);
}

.hero-updated {
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.48);
  font-variant-numeric: tabular-nums;
}

.hero-figure-row {
  display: flex;
  align-items: flex-end;
  gap: 20px;
  flex-wrap: wrap;
  margin-top: 10px;
}

.hero-figure {
  display: flex;
  align-items: baseline;
  gap: 9px;
}

.hero-number {
  font-size: clamp(52px, 5.4vw, 76px);
  font-weight: 750;
  line-height: 1;
  letter-spacing: -0.05em;
  color: #fff;
}

.hero-unit {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.62);
}

.hero-side {
  padding-bottom: 8px;
}

.hero-side-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border: 1px solid rgba(255, 153, 116, 0.32);
  border-radius: 999px;
  background: rgba(237, 91, 43, 0.16);
  color: #ffb694;
  font-size: 12px;
  font-weight: 650;
}

.hero-side-note {
  margin-top: 5px;
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.48);
}

.lane-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 18px;
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.lane {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 8px 10px 9px;
  border-radius: 10px;
  transition: background-color 0.15s ease;
}

.lane:hover {
  background: rgba(255, 255, 255, 0.07);
}

.lane-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.lane-name {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.8);
}

.lane-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
}

.lane-count {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  font-size: 17px;
  font-weight: 750;
  line-height: 1;
  color: #fff;
  font-variant-numeric: tabular-nums;
}

.lane-count small {
  font-size: 10.5px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.45);
}

.lane-track {
  height: 5px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.lane-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: #ff7c4d;
  transition: width 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.lane.terminal .lane-fill {
  background: rgba(156, 201, 255, 0.5);
}

.lane.terminal .lane-count {
  color: rgba(255, 255, 255, 0.76);
}

.hero-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 12px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.4);
}

.approval-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.approval-body {
  display: flex;
  flex-direction: column;
}

.approval-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 13px 22px 14px;
  border-bottom: 1px solid var(--line);
  transition: background-color 0.15s ease;
}

.approval-item:hover {
  background: var(--surface-2);
}

.approval-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.approval-no {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-3);
}

.approval-time {
  font-size: 11.5px;
  color: var(--text-3);
  white-space: nowrap;
}

.approval-summary {
  font-size: 13.5px;
  font-weight: 650;
  line-height: 1.5;
  color: var(--ink-900);
}

.approval-item-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.approval-requester {
  font-size: 11.5px;
  color: var(--text-3);
}

.approval-go {
  margin-left: auto;
  color: var(--text-3);
  transition: transform 0.15s ease;
}

.approval-item:hover .approval-go {
  color: var(--signal-strong);
  transform: translate(1px, -1px);
}

.approval-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: auto;
  padding: 12px 22px 14px;
  border-top: 1px solid var(--line);
  background: var(--surface-2);
}

.approval-role-hint {
  font-size: 11.5px;
  color: var(--text-3);
}

.text-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
  font-weight: 650;
  color: var(--signal-strong);
  white-space: nowrap;
  border-radius: 6px;
}

.text-link:hover {
  color: var(--signal-deep);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.recent-panel {
  min-width: 0;
  overflow: hidden;
}

.recent-empty {
  padding: 4px 0 8px;
}

.dash-table th:first-child,
.dash-table td:first-child {
  padding-left: 22px;
}

.dash-table th:last-child,
.dash-table td:last-child {
  padding-right: 18px;
}

.ticket-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 220px;
  border-radius: 6px;
}

.ticket-no {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-3);
}

.ticket-subject {
  font-size: 13.5px;
  font-weight: 650;
  color: var(--ink-900);
  line-height: 1.45;
}

.ticket-cell:hover .ticket-subject {
  color: var(--signal-strong);
}

.ticket-meta {
  font-size: 11.5px;
  color: var(--text-3);
}

.assignee-cell {
  font-size: 12.5px;
  color: var(--text-2);
  white-space: nowrap;
}

.human-flag {
  display: inline-block;
  margin-right: 5px;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--teal-soft);
  color: var(--teal-ink);
  font-size: 10.5px;
  font-weight: 700;
}

.time-cell {
  font-size: 12.5px;
  color: var(--text-2);
  white-space: nowrap;
}

.arrow-cell {
  width: 28px;
  color: var(--text-3);
}

.ops-column {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.ops-card {
  overflow: hidden;
}

.mini-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  font-weight: 650;
  color: var(--text-2);
  white-space: nowrap;
  border-radius: 6px;
}

.mini-link:hover {
  color: var(--signal-strong);
}

.usage-mini-body {
  padding: 0 22px 18px;
}

.usage-primary {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.usage-primary-value {
  font-size: 32px;
  font-weight: 750;
  line-height: 1.1;
  letter-spacing: -0.04em;
  color: var(--ink-900);
}

.usage-primary-label {
  font-size: 12px;
  color: var(--text-3);
}

.usage-rows {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-top: 11px;
}

.usage-rows > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12.5px;
}

.usage-rows dt {
  color: var(--text-2);
}

.usage-rows dd {
  font-weight: 650;
  color: var(--ink-900);
}

.usage-empty-note {
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--text-3);
}

.shortcut-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  padding: 0 22px 20px;
}

.shortcut {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 11px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  text-align: left;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    transform 0.15s ease;
}

.shortcut:hover {
  border-color: var(--line-strong);
  background: var(--surface-2);
  transform: translateY(-1px);
}

.shortcut-icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  flex: none;
}

.shortcut-icon.is-orange {
  background: var(--signal-soft);
  color: var(--signal-ink);
}
.shortcut-icon.is-blue {
  background: var(--blue-soft);
  color: var(--blue-ink);
}
.shortcut-icon.is-teal {
  background: var(--teal-soft);
  color: var(--teal-ink);
}
.shortcut-icon.is-violet {
  background: var(--violet-soft);
  color: var(--violet-ink);
}

.shortcut-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.shortcut-copy b {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-900);
}

.shortcut-copy small {
  font-size: 11px;
  line-height: 1.45;
  color: var(--text-3);
}

.hero-skeleton {
  height: 392px;
  border-radius: var(--radius-lg);
}
.card-skeleton {
  height: 392px;
  border-radius: var(--radius);
}
.card-skeleton.tall {
  height: 430px;
}
.ops-skeleton {
  height: 204px;
  border-radius: var(--radius);
}

@media (max-width: 1120px) {
  .dash-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .ops-column {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
  }
}

@media (max-width: 680px) {
  .hero-inner {
    padding: 18px 16px 15px;
  }

  .lane-grid {
    grid-template-columns: 1fr;
  }

  .hero-number {
    font-size: 54px;
  }

  .ops-column {
    grid-template-columns: 1fr;
  }

  .shortcut-grid {
    grid-template-columns: 1fr;
  }
}
</style>
