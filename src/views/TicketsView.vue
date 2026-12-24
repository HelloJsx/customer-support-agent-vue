<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Ticket as TicketIcon,
  X,
} from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import PriorityTag from '@/components/PriorityTag.vue'
import EmptyState from '@/components/EmptyState.vue'
import CreateTicketModal from '@/components/CreateTicketModal.vue'
import { api, errorMessage } from '@/lib/api'
import { toast } from '@/lib/toast'
import {
  INTENT_LABELS,
  TICKET_STATUSES,
  TICKET_STATUS_LABELS,
  formatDateTime,
  formatRelative,
} from '@/lib/format'
import type { Ticket, TicketQuery, TicketStats, TicketStatus } from '@/types/api'

const route = useRoute()
const router = useRouter()

const stats = ref<TicketStats | null>(null)
const tickets = ref<Ticket[]>([])
const pageData = ref({ page: 0, size: 10, total: 0, totalPages: 0 })
const size = ref(10)
const loading = ref(true)
const hasLoaded = ref(false)
const listError = ref('')
const customerInput = ref('')
const showCreate = ref(false)
let requestSeq = 0

const status = computed<TicketStatus | ''>(() => {
  const raw = route.query.status
  return typeof raw === 'string' && TICKET_STATUSES.includes(raw as TicketStatus)
    ? (raw as TicketStatus)
    : ''
})

const customerNo = computed(() => {
  const raw = route.query.customerNo
  return typeof raw === 'string' ? raw.trim() : ''
})

const page = computed(() => {
  const raw = Number(route.query.page)
  return Number.isInteger(raw) && raw >= 0 ? raw : 0
})

const activeTab = computed(() => status.value || 'ALL')
const hasFilter = computed(() => Boolean(status.value || customerNo.value))

const tabs = computed(() => [
  { key: '' as const, label: '全部', count: stats.value?.TOTAL },
  ...TICKET_STATUSES.map((item) => ({
    key: item,
    label: TICKET_STATUS_LABELS[item],
    count: stats.value ? stats.value[item] : undefined,
  })),
])

const pageNumbers = computed(() => {
  const totalPages = pageData.value.totalPages
  if (totalPages <= 0) return []
  const windowSize = 5
  const start = Math.max(0, Math.min(page.value - Math.floor(windowSize / 2), totalPages - windowSize))
  const end = Math.min(totalPages, start + windowSize)
  const pages: number[] = []
  for (let index = Math.max(0, start); index < end; index += 1) pages.push(index)
  return pages
})

const emptyDescription = computed(() => {
  if (status.value) return `当前没有“${TICKET_STATUS_LABELS[status.value]}”状态的工单，试试切换状态或查看全部。`
  if (customerNo.value) return `客户 ${customerNo.value} 名下暂无工单，客户不存在或没有工单时也会返回空列表。`
  return '还没有工单。客户对话升级或手动登记后会出现在这里。'
})

watch(
  customerNo,
  (value) => {
    customerInput.value = value
  },
  { immediate: true },
)

watch(
  [status, customerNo, page, size],
  () => {
    void loadList()
  },
  { immediate: true },
)

async function loadStats(): Promise<void> {
  try {
    stats.value = await api.getTicketStats()
  } catch {
    stats.value = null
  }
}

async function loadList(): Promise<void> {
  const seq = ++requestSeq
  loading.value = true
  listError.value = ''
  try {
    const query: TicketQuery = { page: page.value, size: size.value }
    // 与后端口径一致：传 status 时仅按 status 过滤；两个条件不在同一请求中发送。
    if (status.value) query.status = status.value
    else if (customerNo.value) query.customerNo = customerNo.value
    const result = await api.listTickets(query)
    if (seq !== requestSeq) return
    tickets.value = result.items
    pageData.value = {
      page: result.page,
      size: result.size,
      total: result.total,
      totalPages: result.totalPages,
    }
    hasLoaded.value = true
    if (result.total > 0 && result.items.length === 0 && page.value > 0) {
      goPage(Math.max(result.totalPages - 1, 0))
    }
  } catch (error) {
    if (seq !== requestSeq) return
    tickets.value = []
    listError.value = errorMessage(error)
    hasLoaded.value = true
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

function refreshAll(): void {
  void loadStats()
  void loadList()
}

function setStatus(next: TicketStatus | ''): void {
  const query: Record<string, string> = {}
  if (next) query.status = next
  if (status.value === next && !customerNo.value && page.value === 0) {
    void loadList()
    return
  }
  void router.replace({ path: '/tickets', query })
}

function submitCustomer(): void {
  const value = customerInput.value.trim()
  if (!value) {
    clearCustomer()
    return
  }
  if (value === customerNo.value && !status.value && page.value === 0) {
    void loadList()
    return
  }
  void router.replace({ path: '/tickets', query: { customerNo: value } })
}

function clearCustomer(): void {
  customerInput.value = ''
  void router.replace({ path: '/tickets', query: status.value ? { status: status.value } : {} })
}

function resetFilters(): void {
  customerInput.value = ''
  void router.replace({ path: '/tickets', query: {} })
}

function goPage(next: number): void {
  const query: Record<string, string> = {}
  if (status.value) query.status = status.value
  if (!status.value && customerNo.value) query.customerNo = customerNo.value
  if (next > 0) query.page = String(next)
  void router.replace({ path: '/tickets', query })
}

function onSizeChange(event: Event): void {
  const value = Number((event.target as HTMLSelectElement).value)
  size.value = Number.isFinite(value) && value > 0 ? value : 10
  if (page.value > 0) goPage(0)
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
  void loadStats()
})
</script>

<template>
  <div class="tickets-view">
    <PageHeader
      title="工单中心"
      subtitle="按状态或客户号筛选工单，进入详情进行人工接管、回复与状态流转。"
    >
      <button
        type="button"
        class="icon-btn"
        :disabled="loading"
        aria-label="刷新工单列表和统计"
        title="刷新"
        @click="refreshAll"
      >
        <RefreshCw :class="{ spin: loading }" />
      </button>
      <button type="button" class="btn btn-primary" @click="showCreate = true">
        <Plus />
        新建工单
      </button>
    </PageHeader>

    <section class="panel ticket-toolbar" aria-label="工单筛选">
      <div class="filter-tabs" role="tablist" aria-label="按状态筛选">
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

      <form class="customer-search" role="search" @submit.prevent="submitCustomer">
        <div class="search-box">
          <Search :size="15" class="search-ic" aria-hidden="true" />
          <label class="sr-only" for="ticket-customer-filter">按客户号筛选</label>
          <input
            id="ticket-customer-filter"
            v-model="customerInput"
            class="input input-sm search-input"
            type="text"
            maxlength="64"
            placeholder="按客户号精确筛选，如 CUST-001"
            autocomplete="off"
          />
        </div>
        <button type="submit" class="btn btn-secondary btn-sm">
          <Search />
          查询
        </button>
        <button v-if="customerNo" type="button" class="btn btn-ghost btn-sm" @click="clearCustomer">
          <X />
          清除
        </button>
      </form>
    </section>

    <div class="filter-note">
      <p>
        <template v-if="status">
          当前筛选：<b>{{ TICKET_STATUS_LABELS[status] }}</b>（<code>{{ status }}</code>）
        </template>
        <template v-else-if="customerNo">
          当前筛选：客户 <b>{{ customerNo }}</b> 的全部工单
        </template>
        <template v-else>当前显示全部工单，按创建时间倒序</template>
      </p>
      <p class="filter-rule">
        接口口径：传 <code>status</code> 时忽略 <code>customerNo</code>，两类筛选不会同时生效。
      </p>
    </div>

    <section class="panel tickets-panel" aria-label="工单列表">
      <div v-if="listError" role="alert">
        <EmptyState :icon="AlertCircle" title="工单列表加载失败" :description="listError">
          <button type="button" class="btn btn-secondary" @click="loadList">
            <RefreshCw />
            重试
          </button>
        </EmptyState>
      </div>

      <div v-else-if="!hasLoaded && loading" class="skeleton-rows" aria-busy="true">
        <div v-for="index in 6" :key="index" class="skeleton-row">
          <div class="skeleton sk-line" style="width: 30%" />
          <div class="skeleton sk-pill" />
          <div class="skeleton sk-pill short" />
          <div class="skeleton sk-line" style="width: 18%" />
          <div class="skeleton sk-line" style="width: 14%" />
        </div>
      </div>

      <EmptyState
        v-else-if="tickets.length === 0"
        :icon="TicketIcon"
        title="没有符合条件的工单"
        :description="emptyDescription"
      >
        <button v-if="hasFilter" type="button" class="btn btn-secondary" @click="resetFilters">
          <RotateCcw />
          查看全部工单
        </button>
        <button v-else type="button" class="btn btn-primary" @click="showCreate = true">
          <Plus />
          新建工单
        </button>
      </EmptyState>

      <template v-else>
        <div class="table-wrap tickets-table-wrap" :class="{ 'is-refreshing': loading }">
          <table class="data-table tickets-table">
            <thead>
              <tr>
                <th>工单</th>
                <th>客户 / 意图</th>
                <th>状态</th>
                <th>优先级</th>
                <th>处理人</th>
                <th>更新时间</th>
                <th><span class="sr-only">查看详情</span></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="ticket in tickets"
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
                  </RouterLink>
                </td>
                <td>
                  <div class="customer-cell">
                    <span class="customer-no mono">{{ ticket.customerNo }}</span>
                    <span class="intent-sub">{{ INTENT_LABELS[ticket.intent] ?? ticket.intent }}</span>
                  </div>
                </td>
                <td><StatusBadge :status="ticket.status" /></td>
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

        <footer class="pagination">
          <p class="pagination-info">
            共 <b>{{ pageData.total }}</b> 条工单，第 {{ page + 1 }} / {{ Math.max(pageData.totalPages, 1) }} 页
          </p>
          <div class="pagination-controls">
            <label class="size-select">
              <span class="sr-only">每页条数</span>
              <select class="select input-sm" :value="size" @change="onSizeChange">
                <option :value="10">10 条/页</option>
                <option :value="20">20 条/页</option>
                <option :value="50">50 条/页</option>
              </select>
            </label>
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
              :disabled="page + 1 >= pageData.totalPages || loading"
              aria-label="下一页"
              @click="goPage(page + 1)"
            >
              <ChevronRight />
            </button>
          </div>
        </footer>
      </template>
    </section>

    <CreateTicketModal v-if="showCreate" @close="showCreate = false" @created="onCreated" />
  </div>
</template>

<style scoped>
.ticket-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 16px;
}

.ticket-toolbar .filter-tabs {
  flex: 1 1 520px;
  min-width: 0;
}

.customer-search {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 1 380px;
  min-width: 0;
}

.search-box {
  position: relative;
  flex: 1;
  min-width: 0;
}

.search-ic {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-3);
  pointer-events: none;
}

.search-input {
  padding-left: 32px;
}

.filter-note {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  flex-wrap: wrap;
  margin: 12px 2px 12px;
  font-size: 12.5px;
  color: var(--text-2);
}

.filter-note b {
  color: var(--ink-900);
  font-weight: 700;
}

.filter-note code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--surface-3);
  font-family: var(--font-mono);
  font-size: 0.92em;
  color: var(--ink-800);
}

.filter-rule {
  font-size: 11.5px;
  color: var(--text-3);
}

.tickets-panel {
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
  padding: 18px 22px;
  border-bottom: 1px solid var(--line);
}

.skeleton-row:last-child {
  border-bottom: none;
}

.sk-line {
  height: 13px;
}
.sk-pill {
  width: 74px;
  height: 22px;
  border-radius: 999px;
}
.sk-pill.short {
  width: 54px;
}

.tickets-table-wrap {
  transition: opacity 0.15s ease;
}

.tickets-table-wrap.is-refreshing {
  opacity: 0.52;
  pointer-events: none;
}

.tickets-table {
  min-width: 880px;
}

.tickets-table th:first-child,
.tickets-table td:first-child {
  padding-left: 22px;
}

.tickets-table th:last-child,
.tickets-table td:last-child {
  padding-right: 18px;
}

.ticket-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 250px;
  max-width: 400px;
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
  line-height: 1.45;
  color: var(--ink-900);
}

.ticket-cell:hover .ticket-subject {
  color: var(--signal-strong);
}

.customer-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.customer-no {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-900);
}

.intent-sub {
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

.size-select .select {
  min-height: 32px;
  width: 96px;
  padding: 4px 28px 4px 9px;
  font-size: 12px;
  border-radius: 8px;
  background-position: right 8px center;
}

@media (max-width: 720px) {
  .ticket-toolbar {
    padding: 12px;
  }

  .customer-search {
    flex: 1 1 100%;
  }
}
</style>
