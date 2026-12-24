<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Activity,
  AlertCircle,
  CalendarClock,
  Info,
  RefreshCw,
} from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import EmptyState from '@/components/EmptyState.vue'
import TokenBreakdown from '@/components/TokenBreakdown.vue'
import { api, errorMessage } from '@/lib/api'
import { toast } from '@/lib/toast'
import {
  AGENT_LABELS,
  formatCompact,
  formatCost,
  formatDateTime,
  formatDateTimeInput,
  formatNumber,
  formatPercent,
} from '@/lib/format'
import type { UsageQuery, UsageSummary } from '@/types/api'

type PresetKey = '7d' | '30d' | 'all' | 'custom'

const PRESETS: Array<{ key: PresetKey; label: string }> = [
  { key: '7d', label: '近 7 天' },
  { key: '30d', label: '近 30 天' },
  { key: 'all', label: '全部时间' },
  { key: 'custom', label: '自定义' },
]

function buildRange(
  key: PresetKey,
  fromInput: string,
  toInput: string,
): { from?: string; to?: string; error?: string } {
  if (key === '7d' || key === '30d') {
    const days = key === '7d' ? 7 : 30
    const to = new Date()
    const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000)
    return { from: from.toISOString(), to: to.toISOString() }
  }
  if (key === 'all') return {}

  const fromDate = fromInput ? new Date(fromInput) : null
  const toDate = toInput ? new Date(toInput) : null
  if (!fromInput && !toInput) return { error: '请至少填写开始时间或结束时间。' }
  if (fromDate && Number.isNaN(fromDate.getTime())) return { error: '开始时间格式不正确。' }
  if (toDate && Number.isNaN(toDate.getTime())) return { error: '结束时间格式不正确。' }
  if (fromDate && toDate && fromDate.getTime() >= toDate.getTime()) {
    return { error: '开始时间需要早于结束时间。' }
  }
  const result: { from?: string; to?: string } = {}
  if (fromDate) result.from = fromDate.toISOString()
  if (toDate) result.to = toDate.toISOString()
  return result
}

const now = new Date()
const customFrom = ref(formatDateTimeInput(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)))
const customTo = ref(formatDateTimeInput(now))

const initialRange = buildRange('7d', customFrom.value, customTo.value)
const preset = ref<PresetKey>('7d')
const appliedRange = ref<{ from?: string; to?: string }>({
  from: initialRange.from,
  to: initialRange.to,
})
const customError = ref('')

const summary = ref<UsageSummary | null>(null)
const loading = ref(true)
const refreshing = ref(false)
const hasLoaded = ref(false)
const loadError = ref('')
let loadSeq = 0

const isRefreshing = computed(() => loading.value || refreshing.value)
const isZero = computed(() => Boolean(summary.value && summary.value.calls === 0))

const rangeDescription = computed(() => {
  const value = summary.value
  if (!value) return '—'
  if (!value.from && !value.to) return '全部时间'
  if (value.from && value.to) return `${formatDateTime(value.from)} 至 ${formatDateTime(value.to)}`
  if (value.from) return `${formatDateTime(value.from)} 起`
  return `截至 ${formatDateTime(value.to)}`
})

const rangeHint = computed(() => {
  const value = summary.value
  if (!value) return ''
  return value.from || value.to ? '统计口径：左闭右开（from ≤ 记录时间 < to）' : '未设置时间上下界，统计全量记录'
})

watch(
  appliedRange,
  () => {
    void loadSummary()
  },
  { immediate: true },
)

function applyPreset(key: PresetKey): void {
  customError.value = ''
  preset.value = key
  if (key === 'custom') return
  const range = buildRange(key, customFrom.value, customTo.value)
  appliedRange.value = { from: range.from, to: range.to }
}

function applyCustom(): void {
  const range = buildRange('custom', customFrom.value, customTo.value)
  if (range.error) {
    customError.value = range.error
    return
  }
  customError.value = ''
  preset.value = 'custom'
  appliedRange.value = { from: range.from, to: range.to }
}

async function loadSummary(silent = false): Promise<void> {
  const seq = ++loadSeq
  if (silent) refreshing.value = true
  else loading.value = true
  loadError.value = ''
  try {
    const query: UsageQuery = {}
    if (appliedRange.value.from) query.from = appliedRange.value.from
    if (appliedRange.value.to) query.to = appliedRange.value.to
    const result = await api.getUsageSummary(query)
    if (seq !== loadSeq) return
    summary.value = result
    hasLoaded.value = true
  } catch (error) {
    if (seq !== loadSeq) return
    if (silent) toast.error('刷新用量失败', errorMessage(error))
    else loadError.value = errorMessage(error)
  } finally {
    if (seq === loadSeq) {
      loading.value = false
      refreshing.value = false
    }
  }
}

function refresh(): void {
  loadSummary(true)
}

function splitShare(tokens: number): string {
  const total = summary.value?.totalTokens ?? 0
  if (!total) return '0.0%'
  return formatPercent(tokens / total, 1)
}
</script>

<template>
  <div class="usage-view">
    <PageHeader
      title="用量与成本"
      subtitle="统计所选时间范围内的 LLM 调用次数、Token 消耗与预估成本，并按 Agent 与模型分组。"
    >
      <button
        type="button"
        class="icon-btn"
        :disabled="isRefreshing"
        aria-label="刷新用量数据"
        title="刷新用量数据"
        @click="refresh"
      >
        <RefreshCw :class="{ spin: isRefreshing }" />
      </button>
    </PageHeader>

    <section class="panel range-panel" aria-label="时间范围筛选">
      <div class="range-row">
        <div class="preset-group" role="group" aria-label="快捷时间范围">
          <button
            v-for="item in PRESETS"
            :key="item.key"
            type="button"
            class="preset-btn"
            :class="{ active: preset === item.key }"
            :aria-pressed="preset === item.key"
            @click="applyPreset(item.key)"
          >
            {{ item.label }}
          </button>
        </div>
        <div class="range-readout">
          <CalendarClock :size="14" aria-hidden="true" />
          <span class="tnum">{{ rangeDescription }}</span>
        </div>
      </div>

      <form v-if="preset === 'custom'" class="custom-range" novalidate @submit.prevent="applyCustom">
        <div class="field">
          <label class="field-label" for="usage-from">开始时间（含）</label>
          <input
            id="usage-from"
            v-model="customFrom"
            class="input input-sm"
            type="datetime-local"
            @input="customError = ''"
          />
        </div>
        <span class="range-dash" aria-hidden="true">至</span>
        <div class="field">
          <label class="field-label" for="usage-to">结束时间（不含）</label>
          <input
            id="usage-to"
            v-model="customTo"
            class="input input-sm"
            type="datetime-local"
            @input="customError = ''"
          />
        </div>
        <button type="submit" class="btn btn-primary btn-sm apply-btn" :disabled="loading">
          应用范围
        </button>
        <p v-if="customError" class="field-error custom-error">{{ customError }}</p>
      </form>

      <p class="range-hint">
        <Info :size="13" aria-hidden="true" />
        <span>
          时间按本地时区选择，请求时转换为 UTC ISO-8601，区间左闭右开：from ≤ 记录时间 &lt; to。预设范围在点击时按当前时间重新计算。
        </span>
      </p>
    </section>

    <section v-if="loadError && !summary" class="panel">
      <EmptyState :icon="AlertCircle" title="用量数据加载失败" :description="loadError">
        <button type="button" class="btn btn-secondary" @click="loadSummary()">
          <RefreshCw />
          重试
        </button>
      </EmptyState>
    </section>

    <div v-else-if="loading && !summary" class="usage-skeleton" aria-busy="true">
      <div class="skeleton sk-hero" />
      <div class="breakdown-grid">
        <div class="skeleton sk-panel" />
        <div class="skeleton sk-panel" />
      </div>
    </div>

    <template v-else-if="summary">
      <section class="panel usage-hero" :class="{ 'is-refreshing': isRefreshing }">
        <div class="hero-main">
          <p class="hero-kicker">
            <Activity :size="14" aria-hidden="true" />
            Token 消耗
          </p>
          <div class="token-figure">
            <span class="token-total">{{ formatNumber(summary.totalTokens) }}</span>
            <span class="token-unit">总 Token</span>
          </div>
          <p class="token-compact">
            约 {{ formatCompact(summary.totalTokens) }} Token
            <span class="dot-sep">/</span>
            {{ rangeHint }}
          </p>
          <p v-if="isZero" class="zero-note">
            <Info :size="13" aria-hidden="true" />
            所选时间范围内暂无 LLM 调用记录。确定性模式（AI_ENABLED=false）不会产生用量；可调整时间范围，或切换为“全部时间”查看。
          </p>
        </div>

        <div class="hero-side">
          <dl class="kpi-grid">
            <div class="kpi">
              <dt>调用次数</dt>
              <dd class="tnum">{{ formatNumber(summary.calls) }}<small>次</small></dd>
              <span class="kpi-note">按落库用量记录条数统计</span>
            </div>
            <div class="kpi">
              <dt>预估成本</dt>
              <dd class="tnum cost-value">{{ formatCost(summary.estimatedCost) }}</dd>
              <span class="kpi-note">单位与后端费率配置一致</span>
            </div>
          </dl>

          <div class="split-block">
            <div class="split-head">
              <span class="split-title">输入 / 输出 Token 构成</span>
              <span class="split-total tnum">{{ formatNumber(summary.totalTokens) }}</span>
            </div>
            <div
              v-if="summary.totalTokens > 0"
              class="split-bar"
              role="img"
              :aria-label="`输入 Token 占比 ${splitShare(summary.inputTokens)}，输出 Token 占比 ${splitShare(summary.outputTokens)}`"
            >
              <span
                v-if="summary.inputTokens > 0"
                class="split-seg is-input"
                :style="{ flexGrow: summary.inputTokens }"
              />
              <span
                v-if="summary.outputTokens > 0"
                class="split-seg is-output"
                :style="{ flexGrow: summary.outputTokens }"
              />
            </div>
            <div v-else class="split-bar is-empty" aria-hidden="true" />
            <div class="split-legend">
              <div class="legend-item">
                <span class="legend-swatch is-input" aria-hidden="true" />
                <span class="legend-label">输入 Token</span>
                <b class="tnum">{{ formatNumber(summary.inputTokens) }}</b>
                <span class="legend-share tnum">{{ splitShare(summary.inputTokens) }}</span>
              </div>
              <div class="legend-item">
                <span class="legend-swatch is-output" aria-hidden="true" />
                <span class="legend-label">输出 Token</span>
                <b class="tnum">{{ formatNumber(summary.outputTokens) }}</b>
                <span class="legend-share tnum">{{ splitShare(summary.outputTokens) }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div class="breakdown-grid" :class="{ 'is-refreshing': isRefreshing }">
        <TokenBreakdown
          title="按 Agent 分组"
          subtitle="按记录首次出现顺序聚合，图表按总 Token 降序呈现"
          :groups="summary.byAgent"
          :name-map="AGENT_LABELS"
        />
        <TokenBreakdown
          title="按模型分组"
          subtitle="模型为空时归入 unknown，图表按总 Token 降序呈现"
          :groups="summary.byModel"
        />
      </div>

      <div class="usage-note">
        <Info :size="16" aria-hidden="true" />
        <div>
          <p>
            <b>成本口径：</b>(输入 Token × 输入每百万单价 + 输出 Token × 输出每百万单价) ÷ 1,000,000，保留 6 位小数；单位取决于后端费率配置，默认费率为 0 时成本恒为 0.000000。
          </p>
          <p>
            <b>数据来源：</b>llm_usage 表，仅记录真实 LLM 调用；一次请求内多个 Agent 的调用都会计入，calls 为落库记录条数而非会话数。
          </p>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.range-panel {
  padding: 14px 16px 12px;
  margin-bottom: 18px;
}

.range-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
  flex-wrap: wrap;
}

.preset-group {
  display: inline-flex;
  gap: 2px;
  padding: 4px;
  border-radius: 11px;
  background: var(--canvas-deep);
  max-width: 100%;
  overflow-x: auto;
}

.preset-btn {
  padding: 7px 14px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  font-weight: 650;
  white-space: nowrap;
  transition:
    background-color 0.15s ease,
    color 0.15s ease;
}

.preset-btn:hover {
  color: var(--ink-900);
  background: rgba(255, 255, 255, 0.58);
}

.preset-btn.active {
  background: var(--surface);
  color: var(--ink-900);
  box-shadow: var(--shadow-sm);
}

.range-readout {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-2);
}

.range-readout svg {
  color: var(--text-3);
  flex: none;
}

.custom-range {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 13px;
  padding-top: 13px;
  border-top: 1px solid var(--line);
}

.custom-range .field {
  flex: 0 1 220px;
}

.custom-range .input {
  min-height: 36px;
  font-size: 12.5px;
}

.range-dash {
  padding-bottom: 9px;
  font-size: 12px;
  color: var(--text-3);
}

.apply-btn {
  min-height: 36px;
}

.custom-error {
  flex-basis: 100%;
}

.range-hint {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--text-3);
}

.range-hint svg {
  margin-top: 2px;
  flex: none;
}

.usage-hero {
  display: grid;
  grid-template-columns: minmax(250px, 0.82fr) minmax(0, 1.38fr);
  gap: 26px;
  padding: 24px 26px;
  margin-bottom: 18px;
  transition: opacity 0.15s ease;
}

.usage-hero.is-refreshing,
.breakdown-grid.is-refreshing {
  opacity: 0.6;
  pointer-events: none;
}

.hero-main {
  display: flex;
  flex-direction: column;
  padding-right: 26px;
  border-right: 1px solid var(--line);
}

.hero-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 650;
  color: var(--text-3);
}

.token-figure {
  display: flex;
  align-items: baseline;
  gap: 9px;
  flex-wrap: wrap;
  margin-top: 11px;
}

.token-total {
  font-size: clamp(44px, 4.8vw, 62px);
  font-weight: 750;
  line-height: 1;
  letter-spacing: -0.05em;
  color: var(--ink-900);
}

.token-unit {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-3);
}

.token-compact {
  margin-top: 12px;
  font-size: 12.5px;
  color: var(--text-2);
}

.dot-sep {
  margin: 0 5px;
  color: var(--text-3);
}

.zero-note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: auto;
  padding-top: 14px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-3);
}

.zero-note svg {
  margin-top: 2px;
  flex: none;
}

.hero-side {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.kpi {
  padding: 12px 13px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface-2);
  min-width: 0;
}

.kpi dt {
  font-size: 11.5px;
  color: var(--text-3);
}

.kpi dd {
  margin-top: 4px;
  font-size: 26px;
  font-weight: 750;
  line-height: 1.15;
  letter-spacing: -0.035em;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.kpi dd small {
  margin-left: 4px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0;
  color: var(--text-3);
}

.kpi dd.cost-value {
  font-size: 22px;
  letter-spacing: -0.03em;
}

.kpi-note {
  display: block;
  margin-top: 3px;
  font-size: 11px;
  color: var(--text-3);
}

.split-block {
  min-width: 0;
}

.split-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.split-title {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--ink-900);
}

.split-total {
  font-size: 11.5px;
  color: var(--text-3);
}

.split-bar {
  display: flex;
  gap: 2px;
  height: 10px;
  border-radius: 999px;
  overflow: hidden;
  background: transparent;
}

.split-bar.is-empty {
  background: var(--surface-3);
}

.split-seg {
  display: block;
  min-width: 4px;
  height: 100%;
  border-radius: 999px;
}

.split-seg.is-input,
.legend-swatch.is-input {
  background: var(--viz-input);
}

.split-seg.is-output,
.legend-swatch.is-output {
  background: var(--viz-output);
}

.split-legend {
  display: flex;
  align-items: center;
  gap: 8px 20px;
  flex-wrap: wrap;
  margin-top: 10px;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-2);
}

.legend-swatch {
  width: 9px;
  height: 9px;
  border-radius: 3px;
  flex: none;
}

.legend-label {
  color: var(--text-2);
}

.legend-item b {
  font-weight: 750;
  color: var(--ink-900);
}

.legend-share {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--surface-3);
  font-size: 10.5px;
  font-weight: 650;
  color: var(--text-2);
}

.breakdown-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  align-items: start;
  margin-bottom: 18px;
  transition: opacity 0.15s ease;
}

.usage-note {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.6);
  font-size: 12px;
  line-height: 1.65;
  color: var(--text-2);
}

.usage-note svg {
  margin-top: 2px;
  flex: none;
  color: var(--text-3);
}

.usage-note p + p {
  margin-top: 4px;
}

.usage-note b {
  font-weight: 700;
  color: var(--ink-900);
}

.usage-skeleton {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.sk-hero {
  height: 236px;
  border-radius: var(--radius);
}

.sk-panel {
  height: 320px;
  border-radius: var(--radius);
}

@media (max-width: 980px) {
  .usage-hero {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }

  .hero-main {
    padding-right: 0;
    padding-bottom: 20px;
    border-right: none;
    border-bottom: 1px solid var(--line);
  }

  .breakdown-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 600px) {
  .usage-hero {
    padding: 18px 16px;
  }

  .kpi-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .custom-range .field {
    flex: 1 1 100%;
  }

  .range-dash {
    display: none;
  }

  .apply-btn {
    width: 100%;
  }
}
</style>
