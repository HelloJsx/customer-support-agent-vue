<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AlertCircle,
  CalendarClock,
  Check,
  ClipboardCopy,
  Info,
  Package,
  PackageSearch,
  RefreshCw,
  Search,
  Truck,
} from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import TonePill from '@/components/TonePill.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import { api, errorMessage } from '@/lib/api'
import { toast } from '@/lib/toast'
import {
  ORDER_STATUS_EVENTS,
  ORDER_STATUS_LABELS,
  formatDateTime,
  formatMoney,
  formatRelative,
} from '@/lib/format'
import type { Logistics, Order, OrderStatus } from '@/types/api'

const SAMPLE_CUSTOMERS = ['CUST-001', 'CUST-002', 'CUST-003', 'CUST-004']
const ORDER_TONES: Record<OrderStatus, string> = {
  PAID: 'amber',
  SHIPPED: 'blue',
  DELIVERED: 'teal',
  CANCELLED: 'slate',
  REFUNDING: 'violet',
  PARTIALLY_REFUNDED: 'orange',
  REFUNDED: 'teal',
}

const route = useRoute()
const router = useRouter()

const customerInput = ref(readInitialCustomer())
const searchError = ref('')

const activeCustomerNo = ref('')
const orders = ref<Order[]>([])
const ordersLoading = ref(false)
const ordersLoaded = ref(false)
const ordersError = ref('')

const activeOrderNo = ref('')
const orderDetail = ref<Order | null>(null)
const logistics = ref<Logistics | null>(null)
const detailLoading = ref(false)
const detailError = ref('')
const copiedTracking = ref(false)

let ordersSeq = 0
let detailSeq = 0
let lastCustomerKey = ''
let copiedTimer: number | undefined

const activeOrderFromList = computed(() =>
  orders.value.find((item) => item.orderNo === activeOrderNo.value),
)
const latestEvent = computed(() => {
  if (logistics.value?.latestEvent) return logistics.value.latestEvent
  if (orderDetail.value) return ORDER_STATUS_EVENTS[orderDetail.value.status]
  return ''
})

function readInitialCustomer(): string {
  const raw = route.query.customerNo
  return typeof raw === 'string' && raw.trim() ? raw.trim() : 'CUST-001'
}

watch(
  () => [route.query.customerNo, route.query.orderNo] as const,
  () => {
    void syncFromRoute()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (copiedTimer) window.clearTimeout(copiedTimer)
})

async function syncFromRoute(): Promise<void> {
  const rawCustomer = typeof route.query.customerNo === 'string' ? route.query.customerNo.trim() : ''
  const customer = rawCustomer || 'CUST-001'
  const orderNo = typeof route.query.orderNo === 'string' ? route.query.orderNo.trim() : ''

  if (customer !== lastCustomerKey) {
    lastCustomerKey = customer
    await loadOrders(customer, orderNo)
    return
  }

  if (orderNo && orderNo !== activeOrderNo.value) {
    await selectOrder(orderNo, false)
  }

  const needsCanonical = !rawCustomer
  if (needsCanonical) {
    const query: Record<string, string> = { customerNo: customer }
    if (activeOrderNo.value) query.orderNo = activeOrderNo.value
    void router.replace({ path: '/orders', query })
  }
}

async function loadOrders(customerNo: string, requestedOrderNo: string): Promise<void> {
  const seq = ++ordersSeq
  ordersLoading.value = true
  ordersLoaded.value = false
  ordersError.value = ''
  activeCustomerNo.value = customerNo
  activeOrderNo.value = ''
  orderDetail.value = null
  logistics.value = null
  detailError.value = ''

  try {
    const result = await api.getCustomerOrders(customerNo)
    if (seq !== ordersSeq) return
    orders.value = result
    ordersLoaded.value = true

    let target = requestedOrderNo
    if (!target) target = result[0]?.orderNo ?? ''
    if (target) await selectOrder(target, false)

    const query: Record<string, string> = { customerNo }
    if (activeOrderNo.value) query.orderNo = activeOrderNo.value
    const currentCustomer =
      typeof route.query.customerNo === 'string' ? route.query.customerNo.trim() : ''
    const currentOrder = typeof route.query.orderNo === 'string' ? route.query.orderNo.trim() : ''
    if (currentCustomer !== query.customerNo || (query.orderNo || '') !== currentOrder) {
      void router.replace({ path: '/orders', query })
    }
  } catch (error) {
    if (seq !== ordersSeq) return
    orders.value = []
    ordersLoaded.value = true
    ordersError.value = errorMessage(error)
    activeOrderNo.value = ''
    orderDetail.value = null
    logistics.value = null
  } finally {
    if (seq === ordersSeq) ordersLoading.value = false
  }
}

async function selectOrder(
  orderNo: string,
  updateUrl = true,
  force = false,
): Promise<void> {
  const customerNo = activeCustomerNo.value
  if (!customerNo || !orderNo) return
  if (!force && orderNo === activeOrderNo.value && (orderDetail.value || detailLoading.value)) {
    return
  }

  activeOrderNo.value = orderNo
  detailError.value = ''
  copiedTracking.value = false
  const seq = ++detailSeq
  detailLoading.value = true
  orderDetail.value = null
  logistics.value = null

  if (updateUrl) {
    void router.replace({ path: '/orders', query: { customerNo, orderNo } })
  }

  try {
    const [detailResult, logisticsResult] = await Promise.all([
      api.getOrder(orderNo, customerNo),
      api.getOrderLogistics(orderNo, customerNo),
    ])
    if (seq !== detailSeq) return
    orderDetail.value = detailResult
    logistics.value = logisticsResult
  } catch (error) {
    if (seq !== detailSeq) return
    detailError.value = errorMessage(error)
  } finally {
    if (seq === detailSeq) detailLoading.value = false
  }
}

function submitSearch(): void {
  const value = customerInput.value.trim()
  searchError.value = ''
  if (!value) {
    searchError.value = '请输入客户号后再查询，例如 CUST-001。'
    return
  }
  if (value.length > 64) {
    searchError.value = '客户号不能超过 64 个字符。'
    return
  }
  lastCustomerKey = ''
  const currentCustomer =
    typeof route.query.customerNo === 'string' ? route.query.customerNo.trim() : ''
  if (currentCustomer === value && !route.query.orderNo) {
    void syncFromRoute()
  } else {
    void router.replace({ path: '/orders', query: { customerNo: value } })
  }
}

function chooseSample(customerNo: string): void {
  customerInput.value = customerNo
  searchError.value = ''
  submitSearch()
}

function retryOrders(): void {
  const customer = activeCustomerNo.value || customerInput.value.trim() || 'CUST-001'
  lastCustomerKey = customer
  void loadOrders(customer, activeOrderNo.value)
}

function refreshAll(): void {
  const customer = activeCustomerNo.value || customerInput.value.trim() || 'CUST-001'
  lastCustomerKey = customer
  void loadOrders(customer, activeOrderNo.value)
}

function retryDetail(): void {
  if (activeOrderNo.value) void selectOrder(activeOrderNo.value, false, true)
}

async function copyTracking(): Promise<void> {
  const trackingNo =
    orderDetail.value?.trackingNo || logistics.value?.trackingNo || activeOrderFromList.value?.trackingNo
  if (!trackingNo) return
  try {
    await navigator.clipboard.writeText(trackingNo)
    copiedTracking.value = true
    toast.success('已复制物流单号', trackingNo)
    if (copiedTimer) window.clearTimeout(copiedTimer)
    copiedTimer = window.setTimeout(() => {
      copiedTracking.value = false
    }, 1800)
  } catch {
    toast.error('复制失败', '请手动选中物流单号后复制。')
  }
}
</script>

<template>
  <div class="orders-view">
    <PageHeader
      title="订单查询"
      subtitle="按客户号查看订单列表，并核对订单详情与物流进展。物流最新事件由订单状态推导，并非承运商实时轨迹。"
    >
      <button
        type="button"
        class="icon-btn"
        :disabled="ordersLoading || detailLoading"
        aria-label="刷新订单数据"
        title="刷新订单数据"
        @click="refreshAll"
      >
        <RefreshCw :class="{ spin: ordersLoading || detailLoading }" />
      </button>
    </PageHeader>

    <section class="panel order-search" aria-label="按客户号查询订单">
      <form class="search-form" role="search" @submit.prevent="submitSearch">
        <div class="field search-field">
          <label class="field-label" for="order-customer-no">客户号</label>
          <div class="search-row">
            <div class="search-box">
              <Search :size="16" class="search-ic" aria-hidden="true" />
              <input
                id="order-customer-no"
                v-model="customerInput"
                class="input search-input"
                :class="{ 'input-invalid': searchError }"
                type="text"
                maxlength="64"
                placeholder="输入客户号，例如 CUST-001"
                autocomplete="off"
                :aria-invalid="Boolean(searchError)"
                @input="searchError = ''"
              />
            </div>
            <button type="submit" class="btn btn-primary" :disabled="ordersLoading">
              <Search />
              查询订单
            </button>
          </div>
          <span v-if="searchError" class="field-error">{{ searchError }}</span>
        </div>

        <div class="sample-row">
          <span class="sample-label">演示客户</span>
          <button
            v-for="sample in SAMPLE_CUSTOMERS"
            :key="sample"
            type="button"
            class="sample-chip mono"
            :class="{ active: activeCustomerNo === sample }"
            @click="chooseSample(sample)"
          >
            {{ sample }}
          </button>
        </div>
      </form>
      <p class="search-hint">
        <Info :size="14" aria-hidden="true" />
        客户不存在或没有订单时接口返回空列表；订单详情接口要求同时提供 <code>customerNo</code>。
      </p>
    </section>

    <div class="orders-grid">
      <aside class="panel orders-list-panel" aria-label="订单列表">
        <header class="panel-head is-bordered">
          <div>
            <h2 class="panel-title">
              <Package />
              订单列表
            </h2>
            <p class="panel-sub">
              <template v-if="activeCustomerNo">
                客户 {{ activeCustomerNo }} · 共 {{ orders.length }} 笔订单
              </template>
              <template v-else>等待查询客户订单</template>
            </p>
          </div>
        </header>

        <div class="orders-list-body" :class="{ 'is-refreshing': ordersLoading && orders.length > 0 }">
          <LoadingBlock v-if="ordersLoading && !orders.length" label="正在查询客户订单…" />

          <EmptyState
            v-else-if="ordersError"
            :icon="AlertCircle"
            title="订单列表加载失败"
            :description="ordersError"
          >
            <button type="button" class="btn btn-secondary btn-sm" @click="retryOrders">
              <RefreshCw :size="14" />
              重试
            </button>
          </EmptyState>

          <EmptyState
            v-else-if="ordersLoaded && !orders.length"
            :icon="Package"
            title="该客户暂无订单"
            description="客户不存在或没有订单时，接口统一返回空数组。可以换一个客户号再试。"
          />

          <button
            v-for="order in orders"
            :key="order.orderNo"
            type="button"
            class="order-card"
            :class="{ active: order.orderNo === activeOrderNo }"
            :aria-current="order.orderNo === activeOrderNo ? 'true' : undefined"
            @click="selectOrder(order.orderNo)"
          >
            <span class="order-card-top">
              <span class="order-card-no mono">{{ order.orderNo }}</span>
              <TonePill :tone="ORDER_TONES[order.status]" dot small>
                {{ ORDER_STATUS_LABELS[order.status] }}
              </TonePill>
            </span>
            <span class="order-card-item">{{ order.itemSummary }}</span>
            <span class="order-card-foot">
              <strong class="tnum">{{ formatMoney(order.totalAmount, order.currency) }}</strong>
              <span class="tnum" :title="formatDateTime(order.paidAt)">
                支付于 {{ formatRelative(order.paidAt) }}
              </span>
            </span>
          </button>
        </div>
      </aside>

      <section class="panel order-detail-panel" aria-label="订单详情与物流">
        <LoadingBlock v-if="detailLoading" label="正在加载订单详情与物流…" />

        <EmptyState
          v-else-if="detailError"
          :icon="AlertCircle"
          :title="detailError.includes('未查询到订单') ? '未查询到订单' : '订单详情加载失败'"
          :description="detailError"
        >
          <button type="button" class="btn btn-secondary" @click="retryDetail">
            <RefreshCw />
            重试
          </button>
        </EmptyState>

        <EmptyState
          v-else-if="!activeOrderNo"
          :icon="ordersLoaded && !orders.length ? Package : PackageSearch"
          :title="ordersLoaded && !orders.length ? '该客户没有可查看的订单' : '选择一笔订单查看详情'"
          :description="
            ordersLoaded && !orders.length
              ? '客户不存在或没有订单时接口返回空数组，可更换客户号后重新查询。'
              : '在左侧订单列表中选择订单，查看订单信息与物流最新进展。'
          "
        />

        <template v-else-if="orderDetail">
          <header class="order-detail-head">
            <div class="order-detail-copy">
              <p class="order-kicker">订单详情</p>
              <div class="order-title-row">
                <h2 class="order-no mono">{{ orderDetail.orderNo }}</h2>
                <TonePill :tone="ORDER_TONES[orderDetail.status]" dot>
                  {{ ORDER_STATUS_LABELS[orderDetail.status] }}
                </TonePill>
              </div>
              <p class="order-item">{{ orderDetail.itemSummary }}</p>
              <p class="order-owner">
                归属客户
                <RouterLink
                  class="owner-link mono"
                  :to="{ path: '/orders', query: { customerNo: orderDetail.customerNo } }"
                >
                  {{ orderDetail.customerNo }}
                </RouterLink>
              </p>
            </div>
            <div class="order-amount">
              <span class="order-amount-label">实付金额</span>
              <strong class="order-amount-value tnum">
                {{ formatMoney(orderDetail.totalAmount, orderDetail.currency) }}
              </strong>
              <span class="order-amount-currency">{{ orderDetail.currency }}</span>
            </div>
          </header>

          <div class="order-body">
            <dl class="order-facts">
              <div class="fact">
                <dt><CalendarClock :size="14" aria-hidden="true" /> 支付时间</dt>
                <dd class="tnum">{{ formatDateTime(orderDetail.paidAt) }}</dd>
              </div>
              <div class="fact">
                <dt><CalendarClock :size="14" aria-hidden="true" /> 签收时间</dt>
                <dd class="tnum">
                  <template v-if="orderDetail.deliveredAt">{{ formatDateTime(orderDetail.deliveredAt) }}</template>
                  <span v-else class="fact-muted">尚未签收</span>
                </dd>
              </div>
              <div class="fact">
                <dt><Truck :size="14" aria-hidden="true" /> 承运商</dt>
                <dd>
                  <template v-if="orderDetail.carrier || logistics?.carrier">
                    {{ orderDetail.carrier || logistics?.carrier }}
                  </template>
                  <span v-else class="fact-muted">未发货 / 无承运商</span>
                </dd>
              </div>
              <div class="fact">
                <dt><Package :size="14" aria-hidden="true" /> 物流单号</dt>
                <dd>
                  <template v-if="orderDetail.trackingNo || logistics?.trackingNo">
                    <span class="tracking-no mono">
                      {{ orderDetail.trackingNo || logistics?.trackingNo }}
                    </span>
                    <button
                      type="button"
                      class="copy-btn"
                      :aria-label="`复制物流单号 ${orderDetail.trackingNo || logistics?.trackingNo}`"
                      :title="`复制物流单号 ${orderDetail.trackingNo || logistics?.trackingNo}`"
                      @click="copyTracking"
                    >
                      <Check v-if="copiedTracking" :size="13" />
                      <ClipboardCopy v-else :size="13" />
                    </button>
                  </template>
                  <span v-else class="fact-muted">尚未生成物流单号</span>
                </dd>
              </div>
            </dl>

            <section class="logistics-box" aria-labelledby="logistics-title">
              <div class="logistics-head">
                <div>
                  <h3 id="logistics-title" class="logistics-title">物流最新进展</h3>
                  <p class="logistics-sub">来自订单物流接口，最新事件由订单状态推导</p>
                </div>
                <TonePill :tone="ORDER_TONES[logistics?.status || orderDetail.status]" dot small>
                  {{ ORDER_STATUS_LABELS[logistics?.status || orderDetail.status] }}
                </TonePill>
              </div>
              <div class="logistics-event">
                <span class="logistics-icon" aria-hidden="true">
                  <Truck :size="21" />
                </span>
                <div class="logistics-event-copy">
                  <p class="logistics-event-text">{{ latestEvent }}</p>
                  <p class="logistics-event-meta">
                    <template v-if="logistics?.carrier || logistics?.trackingNo">
                      {{ logistics?.carrier || '承运商待更新' }}
                      <span v-if="logistics?.trackingNo" class="mono"> · {{ logistics.trackingNo }}</span>
                    </template>
                    <template v-else>该订单当前没有承运商或物流单号信息</template>
                  </p>
                </div>
              </div>
              <p class="logistics-note">
                <Info :size="13" aria-hidden="true" />
                物流轨迹不是真实承运商实时数据；如物流长时间未更新，可结合工单联系承运商催件。
              </p>
            </section>

            <div class="order-links">
              <RouterLink
                class="link-card"
                :to="{ path: '/tickets', query: { customerNo: orderDetail.customerNo } }"
              >
                <span class="link-card-copy">
                  <b>查看该客户的工单</b>
                  <small>按客户号筛选全部工单，查看是否有关联售后问题</small>
                </span>
                <span class="link-card-arrow" aria-hidden="true">前往</span>
              </RouterLink>
            </div>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
.order-search {
  padding: 18px 22px 16px;
  margin-bottom: 18px;
}

.search-form {
  display: flex;
  align-items: flex-end;
  gap: 14px 22px;
  flex-wrap: wrap;
}

.search-field {
  flex: 1 1 420px;
  max-width: 560px;
}

.search-row {
  display: flex;
  gap: 8px;
}

.search-box {
  position: relative;
  flex: 1;
  min-width: 0;
}

.search-ic {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-3);
  pointer-events: none;
}

.search-input {
  padding-left: 36px;
}

.sample-row {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  padding-bottom: 2px;
}

.sample-label {
  font-size: 12px;
  color: var(--text-3);
  margin-right: 2px;
}

.sample-chip {
  padding: 5px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 11.5px;
  font-weight: 600;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    color 0.15s ease;
}

.sample-chip:hover {
  border-color: var(--line-strong);
  color: var(--ink-900);
}

.sample-chip.active {
  border-color: rgba(31, 111, 235, 0.3);
  background: var(--blue-soft);
  color: var(--blue-ink);
}

.search-hint {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-3);
}

.search-hint svg {
  margin-top: 2px;
  flex: none;
}

.search-hint code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--surface-3);
  font-family: var(--font-mono);
  font-size: 0.92em;
  color: var(--ink-800);
}

.orders-grid {
  display: grid;
  grid-template-columns: minmax(290px, 0.86fr) minmax(0, 1.6fr);
  gap: 18px;
  align-items: start;
}

.orders-list-panel {
  overflow: hidden;
}

.orders-list-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  transition: opacity 0.15s ease;
}

.orders-list-body.is-refreshing {
  opacity: 0.55;
  pointer-events: none;
}

.order-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
  padding: 12px 13px;
  border: 1px solid transparent;
  border-radius: 12px;
  background: transparent;
  text-align: left;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.order-card:hover {
  background: var(--surface-2);
}

.order-card.active {
  border-color: rgba(31, 111, 235, 0.24);
  background: #f3f8fe;
  box-shadow: inset 3px 0 0 var(--blue);
}

.order-card-top,
.order-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.order-card-no {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-900);
}

.order-card-item {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
  line-height: 1.45;
}

.order-card-foot {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--text-3);
}

.order-card-foot strong {
  font-size: 13px;
  font-weight: 750;
  color: var(--ink-900);
}

.order-detail-panel {
  overflow: hidden;
  min-width: 0;
  min-height: 430px;
}

.order-detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  padding: 22px 24px 18px;
  border-bottom: 1px solid var(--line);
  background:
    radial-gradient(360px 160px at 100% 0%, rgba(31, 111, 235, 0.06), transparent 70%),
    var(--surface);
}

.order-detail-copy {
  flex: 1 1 300px;
  min-width: 0;
}

.order-kicker {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--text-3);
}

.order-title-row {
  display: flex;
  align-items: center;
  gap: 9px;
  flex-wrap: wrap;
  margin-top: 5px;
}

.order-no {
  font-size: clamp(20px, 2.2vw, 26px);
  font-weight: 750;
  letter-spacing: -0.03em;
  color: var(--ink-900);
  line-height: 1.2;
}

.order-item {
  margin-top: 7px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.order-owner {
  margin-top: 7px;
  font-size: 12px;
  color: var(--text-3);
}

.owner-link {
  margin-left: 4px;
  color: var(--blue-ink);
  font-weight: 600;
}

.owner-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.order-amount {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  flex: none;
}

.order-amount-label {
  font-size: 11.5px;
  color: var(--text-3);
}

.order-amount-value {
  margin-top: 2px;
  font-size: clamp(24px, 2.5vw, 32px);
  font-weight: 750;
  line-height: 1.15;
  letter-spacing: -0.035em;
  color: var(--ink-900);
}

.order-amount-currency {
  margin-top: 2px;
  font-size: 11px;
  color: var(--text-3);
  font-family: var(--font-mono);
}

.order-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px 24px 24px;
}

.order-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.fact {
  padding: 11px 12px;
  border: 1px solid var(--line);
  border-radius: 11px;
  background: var(--surface-2);
  min-width: 0;
}

.fact dt {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--text-3);
}

.fact dt svg {
  flex: none;
}

.fact dd {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 5px;
  font-size: 13px;
  font-weight: 650;
  color: var(--ink-900);
  min-height: 24px;
  overflow-wrap: anywhere;
}

.fact-muted {
  font-weight: 500;
  color: var(--text-3);
}

.tracking-no {
  font-size: 12.5px;
  font-weight: 600;
}

.copy-btn {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--surface);
  color: var(--text-2);
}

.copy-btn:hover {
  border-color: var(--line-strong);
  color: var(--ink-900);
}

.logistics-box {
  padding: 16px 16px 14px;
  border: 1px solid rgba(31, 111, 235, 0.16);
  border-radius: 13px;
  background: linear-gradient(180deg, #f9fbff 0%, #f4f8fe 100%);
}

.logistics-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.logistics-title {
  font-size: 14px;
  font-weight: 750;
  color: var(--ink-900);
  letter-spacing: -0.01em;
}

.logistics-sub {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--text-3);
}

.logistics-event {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  margin-top: 14px;
}

.logistics-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: var(--blue);
  color: #fff;
  flex: none;
  box-shadow: 0 10px 20px -12px rgba(31, 111, 235, 0.7);
}

.logistics-event-copy {
  min-width: 0;
  padding-top: 1px;
}

.logistics-event-text {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.45;
  color: var(--ink-900);
}

.logistics-event-meta {
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.logistics-note {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin-top: 13px;
  padding-top: 11px;
  border-top: 1px solid rgba(31, 111, 235, 0.12);
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--text-3);
}

.logistics-note svg {
  margin-top: 2px;
  flex: none;
}

.link-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.link-card:hover {
  border-color: var(--line-strong);
  background: var(--surface-2);
}

.link-card-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.link-card-copy b {
  font-size: 13px;
  font-weight: 650;
  color: var(--ink-900);
}

.link-card-copy small {
  font-size: 11.5px;
  color: var(--text-3);
}

.link-card-arrow {
  flex: none;
  font-size: 12px;
  font-weight: 650;
  color: var(--signal-strong);
}

@media (max-width: 980px) {
  .orders-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .orders-list-body {
    max-height: 360px;
    overflow-y: auto;
  }
}

@media (max-width: 600px) {
  .search-row {
    flex-direction: column;
    align-items: stretch;
  }

  .order-detail-head,
  .order-body {
    padding-left: 16px;
    padding-right: 16px;
  }

  .order-facts {
    grid-template-columns: minmax(0, 1fr);
  }

  .order-amount {
    align-items: flex-start;
  }
}
</style>
