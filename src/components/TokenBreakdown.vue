<script setup lang="ts">
import { computed, ref } from 'vue'
import { BarChart3, Table2 } from '@lucide/vue'
import type { UsageGroup } from '@/types/api'
import { formatCompact, formatCost, formatNumber, formatPercent } from '@/lib/format'

const props = defineProps<{
  title: string
  subtitle?: string
  groups: UsageGroup[]
  nameMap?: Record<string, string>
}>()

const view = ref<'chart' | 'table'>('chart')

const sorted = computed(() => [...(props.groups ?? [])].sort((a, b) => b.totalTokens - a.totalTokens))
const maxTokens = computed(() => Math.max(...sorted.value.map((item) => item.totalTokens), 1))
const totalTokens = computed(() => sorted.value.reduce((sum, item) => sum + item.totalTokens, 0))
const totalCalls = computed(() => sorted.value.reduce((sum, item) => sum + item.calls, 0))
const totalCost = computed(() => sorted.value.reduce((sum, item) => sum + item.estimatedCost, 0))

function displayName(key: string): string {
  return props.nameMap?.[key] ?? key
}

function barWidth(group: UsageGroup): string {
  if (!group.totalTokens) return '0%'
  return `${Math.max((group.totalTokens / maxTokens.value) * 100, 1.2)}%`
}

function share(group: UsageGroup): string {
  if (!totalTokens.value) return '0.0%'
  return formatPercent(group.totalTokens / totalTokens.value, 1)
}

function tooltip(group: UsageGroup): string {
  return `${displayName(group.key)}：${formatNumber(group.totalTokens)} Token（输入 ${formatNumber(group.inputTokens)} / 输出 ${formatNumber(group.outputTokens)}），${group.calls} 次调用，预估成本 ${formatCost(group.estimatedCost)}`
}
</script>

<template>
  <section class="panel breakdown">
    <header class="breakdown-head">
      <div>
        <h2 class="panel-title">{{ title }}</h2>
        <p v-if="subtitle" class="panel-sub">{{ subtitle }}</p>
      </div>
      <div class="view-switch" role="group" aria-label="切换图表或表格视图">
        <button
          type="button"
          class="view-btn"
          :class="{ active: view === 'chart' }"
          :aria-pressed="view === 'chart'"
          @click="view = 'chart'"
        >
          <BarChart3 :size="14" />
          条形图
        </button>
        <button
          type="button"
          class="view-btn"
          :class="{ active: view === 'table' }"
          :aria-pressed="view === 'table'"
          @click="view = 'table'"
        >
          <Table2 :size="14" />
          表格
        </button>
      </div>
    </header>

    <div v-if="!sorted.length" class="breakdown-empty">
      <p class="empty-title">暂无分组数据</p>
      <p class="empty-desc">所选时间范围内没有可统计的调用记录。</p>
    </div>

    <div v-else-if="view === 'chart'" class="bar-list">
      <div
        v-for="group in sorted"
        :key="group.key"
        class="bar-row"
        :title="tooltip(group)"
        tabindex="0"
      >
        <div class="bar-meta">
          <span class="bar-name">{{ displayName(group.key) }}</span>
          <span class="bar-facts tnum">
            {{ group.calls }} 次 · 占比 {{ share(group) }} · 成本 {{ formatCost(group.estimatedCost) }}
          </span>
        </div>
        <div class="bar-plot">
          <div class="bar-track" aria-hidden="true">
            <div class="bar-fill" :style="{ width: barWidth(group) }" />
          </div>
          <span class="bar-value">{{ formatCompact(group.totalTokens) }}</span>
        </div>
      </div>
      <p class="chart-note">
        条形长度表示总 Token，右侧为对应数值。悬停或聚焦任一条形可查看输入、输出 Token 与调用次数。
      </p>
    </div>

    <div v-else class="table-wrap">
      <table class="data-table breakdown-table">
        <thead>
          <tr>
            <th>分组</th>
            <th class="num">调用次数</th>
            <th class="num">输入 Token</th>
            <th class="num">输出 Token</th>
            <th class="num">总 Token</th>
            <th class="num">预估成本</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="group in sorted" :key="group.key">
            <td>
              <div class="table-name">{{ displayName(group.key) }}</div>
              <div v-if="displayName(group.key) !== group.key" class="table-key mono">{{ group.key }}</div>
            </td>
            <td class="num tnum">{{ formatNumber(group.calls) }}</td>
            <td class="num tnum">{{ formatNumber(group.inputTokens) }}</td>
            <td class="num tnum">{{ formatNumber(group.outputTokens) }}</td>
            <td class="num tnum strong">{{ formatNumber(group.totalTokens) }}</td>
            <td class="num tnum">{{ formatCost(group.estimatedCost) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td>合计</td>
            <td class="num tnum">{{ formatNumber(totalCalls) }}</td>
            <td class="num tnum">{{ formatNumber(sorted.reduce((sum, item) => sum + item.inputTokens, 0)) }}</td>
            <td class="num tnum">{{ formatNumber(sorted.reduce((sum, item) => sum + item.outputTokens, 0)) }}</td>
            <td class="num tnum strong">{{ formatNumber(totalTokens) }}</td>
            <td class="num tnum">{{ formatCost(totalCost) }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>
</template>

<style scoped>
.breakdown {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.breakdown-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 22px 12px;
  flex-wrap: wrap;
}

.view-switch {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 9px;
  background: var(--canvas-deep);
  flex: none;
}

.view-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 9px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
}

.view-btn:hover {
  color: var(--ink-900);
}

.view-btn.active {
  background: var(--surface);
  color: var(--ink-900);
  box-shadow: var(--shadow-sm);
}

.bar-list {
  display: flex;
  flex-direction: column;
  gap: 17px;
  padding: 10px 22px 18px;
}

.bar-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  border-radius: 6px;
}

.bar-row:focus-visible {
  outline-offset: 4px;
}

.bar-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.bar-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-900);
}

.bar-facts {
  font-size: 11.5px;
  color: var(--text-3);
}

.bar-plot {
  display: flex;
  align-items: center;
  gap: 8px;
}

.bar-track {
  width: calc(100% - 76px);
  height: 10px;
  border-radius: 0 4px 4px 0;
  background: #eaf2fd;
  flex: none;
}

.bar-fill {
  height: 100%;
  min-width: 3px;
  border-radius: 0 4px 4px 0;
  background: var(--viz-bar);
}

.bar-value {
  flex: none;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-900);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.chart-note {
  margin-top: 2px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--text-3);
}

.breakdown-empty {
  padding: 34px 22px 40px;
  text-align: center;
}

.breakdown-table th:first-child,
.breakdown-table td:first-child {
  padding-left: 22px;
}

.breakdown-table th:last-child,
.breakdown-table td:last-child {
  padding-right: 22px;
}

.breakdown-table .num {
  text-align: right;
  white-space: nowrap;
}

.breakdown-table .strong {
  font-weight: 700;
  color: var(--ink-900);
}

.breakdown-table tfoot td {
  border-top: 1px solid var(--line-strong);
  border-bottom: none;
  background: var(--surface-2);
  font-weight: 700;
  color: var(--ink-900);
}

.table-name {
  font-weight: 650;
  color: var(--ink-900);
}

.table-key {
  margin-top: 1px;
  font-size: 11px;
  color: var(--text-3);
}
</style>
