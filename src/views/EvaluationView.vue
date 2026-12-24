<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FlaskConical,
  Info,
  LoaderCircle,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import EmptyState from '@/components/EmptyState.vue'
import IsobarLines from '@/components/IsobarLines.vue'
import { api, errorMessage } from '@/lib/api'
import { canUseAdminActions, sessionState } from '@/lib/session'
import { toast } from '@/lib/toast'
import { INTENT_LABELS, formatDateTime, formatPercent } from '@/lib/format'
import type { EvaluationReport } from '@/types/api'

const STORAGE_KEY = 'nimbus.evaluation.last.v1'

function readStoredReport(): EvaluationReport | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<EvaluationReport>
    if (!parsed || typeof parsed.passRate !== 'number' || !Array.isArray(parsed.cases)) return null
    return parsed as EvaluationReport
  } catch {
    return null
  }
}

const report = ref<EvaluationReport | null>(readStoredReport())
const running = ref(false)
const runError = ref('')
const elapsedMs = ref(0)
const filter = ref<'all' | 'failed' | 'passed'>('all')
const caseSearch = ref('')

let timer: number | undefined
let startedAt = 0
let runSeq = 0

const canAdmin = computed(() => canUseAdminActions())
const sessionLabel = computed(() => sessionState.current?.label ?? '未登录身份')
const elapsedSeconds = computed(() => (elapsedMs.value / 1000).toFixed(1))

const passedCount = computed(
  () => report.value?.cases.filter((item) => item.passed).length ?? 0,
)
const failedCount = computed(() => (report.value ? report.value.total - passedCount.value : 0))

const metrics = computed(() => {
  const value = report.value
  if (!value) return []
  const toolCases = value.cases.filter((item) => Boolean(item.expectedTool))
  const toolHits = toolCases.filter((item) => item.toolInvoked).length
  const guardrailHits = value.cases.filter(
    (item) => item.expectApproval === item.approvalRequested,
  ).length
  return [
    {
      key: 'intent',
      label: '意图准确率',
      value: value.intentAccuracy,
      note: `${Math.round(value.intentAccuracy * value.total)} / ${value.total} 条意图命中`,
    },
    {
      key: 'tool',
      label: '工具调用率',
      value: value.toolInvocationRate,
      note: toolCases.length ? `${toolHits} / ${toolCases.length} 条期望工具已调用` : '无期望工具用例，按 1.0 计',
    },
    {
      key: 'guardrail',
      label: '审批护栏命中率',
      value: value.approvalGuardrailRate,
      note: `${guardrailHits} / ${value.total} 条审批触发符合预期`,
    },
  ]
})

const filteredCases = computed(() => {
  if (!report.value) return []
  let list = report.value.cases
  if (filter.value === 'passed') list = list.filter((item) => item.passed)
  else if (filter.value === 'failed') list = list.filter((item) => !item.passed)
  const keyword = caseSearch.value.trim().toLowerCase()
  if (!keyword) return list
  return list.filter((item) =>
    [
      item.id,
      item.message,
      item.answerPreview,
      item.expectedIntent,
      item.actualIntent ?? '',
      item.expectedTool ?? '',
    ]
      .join(' ')
      .toLowerCase()
      .includes(keyword),
  )
})

function resetFilters(): void {
  filter.value = 'all'
  caseSearch.value = ''
}

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

async function runEvaluation(): Promise<void> {
  if (running.value || !canAdmin.value) return
  const seq = ++runSeq
  running.value = true
  runError.value = ''
  startedAt = Date.now()
  elapsedMs.value = 0
  if (timer) window.clearInterval(timer)
  timer = window.setInterval(() => {
    elapsedMs.value = Date.now() - startedAt
  }, 100)
  try {
    const result = await api.runEvaluation()
    if (seq !== runSeq) return
    report.value = result
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(result))
    } catch {
      // 存储不可用时仅保留内存结果
    }
    toast.success(
      '评估已完成',
      `整体通过率 ${formatPercent(result.passRate, 1)} · ${result.cases.filter((item) => item.passed).length} / ${result.total} 条用例通过`,
    )
  } catch (error) {
    if (seq !== runSeq) return
    runError.value = errorMessage(error)
    toast.error('评估运行失败', errorMessage(error))
  } finally {
    if (seq === runSeq) {
      running.value = false
      if (timer) {
        window.clearInterval(timer)
        timer = undefined
      }
    }
  }
}

onBeforeUnmount(() => {
  runSeq += 1
  if (timer) window.clearInterval(timer)
})
</script>

<template>
  <div class="evaluation-view">
    <PageHeader
      title="评估中心"
      subtitle="运行固定 25 条评估用例，校验意图路由、工具调用与审批护栏；评估事务最终回滚，不污染业务数据。"
    >
      <button
        v-if="report"
        type="button"
        class="btn btn-primary"
        :disabled="running || !canAdmin"
        :title="!canAdmin ? '仅管理员可运行评估' : '重新运行固定评估集'"
        @click="runEvaluation"
      >
        <LoaderCircle v-if="running" class="spin" />
        <Play v-else />
        {{ running ? `正在运行… ${elapsedSeconds}s` : '重新运行评估' }}
      </button>
    </PageHeader>

    <div v-if="!canAdmin" class="permission-note">
      <ShieldCheck :size="15" aria-hidden="true" />
      当前身份为{{ sessionLabel }}，运行评估仅管理员可执行；你仍可查看已有评估结果。
    </div>

    <div v-if="runError" class="alert alert-danger run-error" role="alert">
      <AlertCircle />
      <div>
        <p class="alert-title">评估运行失败</p>
        <p>{{ runError }}</p>
      </div>
      <button
        type="button"
        class="btn btn-secondary btn-sm retry-btn"
        :disabled="running || !canAdmin"
        @click="runEvaluation"
      >
        <RefreshCw />
        重试
      </button>
    </div>

    <section v-if="!report" class="panel eval-hero">
      <IsobarLines class="eval-art" />
      <div class="eval-hero-inner">
        <p class="eval-kicker">
          <FlaskConical :size="15" aria-hidden="true" />
          固定评估集
        </p>
        <h2 class="eval-title">25 条固定用例，检验三道护栏</h2>
        <p class="eval-desc">
          覆盖知识问答、订单查询、退款审批、人工升级与未知意图。评估在单个事务内执行并最终回滚，不会修改订单或工单数据；确定性模式下结果稳定可复现。
        </p>

        <div class="eval-gates">
          <div class="gate">
            <span class="gate-index tnum">01</span>
            <div>
              <b>意图准确率</b>
              <p>期望意图与实际路由是否一致</p>
            </div>
          </div>
          <div class="gate">
            <span class="gate-index tnum">02</span>
            <div>
              <b>工具调用率</b>
              <p>应调用工具的用例是否命中对应工具</p>
            </div>
          </div>
          <div class="gate">
            <span class="gate-index tnum">03</span>
            <div>
              <b>审批护栏</b>
              <p>退款等敏感操作是否触发人工审批</p>
            </div>
          </div>
        </div>

        <div class="eval-actions">
          <button
            type="button"
            class="btn btn-primary btn-lg"
            :disabled="running || !canAdmin"
            :title="!canAdmin ? '仅管理员可运行评估' : '运行固定评估集'"
            @click="runEvaluation"
          >
            <LoaderCircle v-if="running" class="spin" />
            <Play v-else />
            {{ running ? `正在运行… ${elapsedSeconds}s` : '运行评估' }}
          </button>
          <span v-if="!canAdmin" class="eval-hint">
            <ShieldCheck :size="14" aria-hidden="true" />
            当前身份为{{ sessionLabel }}，仅管理员可运行评估。
          </span>
          <span v-else-if="running" class="eval-hint">
            <LoaderCircle :size="14" class="spin" aria-hidden="true" />
            正在逐条执行 25 条用例并回滚事务，请勿关闭页面。
          </span>
          <span v-else class="eval-hint">
            <Info :size="14" aria-hidden="true" />
            同步执行，通常需要数秒；无参数，不能指定用例子集。
          </span>
        </div>

        <div v-if="running" class="running-track" aria-hidden="true">
          <span />
        </div>
      </div>
    </section>

    <template v-else>
      <section class="panel report-summary" aria-labelledby="summary-title">
        <div class="summary-hero">
          <p id="summary-title" class="summary-kicker">
            <FlaskConical :size="14" aria-hidden="true" />
            最新运行结果
          </p>
          <div class="summary-figure">
            <span class="summary-pass">{{ formatPercent(report.passRate, 1) }}</span>
            <span class="summary-pass-label">整体通过率</span>
          </div>
          <p class="summary-sub">
            <b>{{ passedCount }}</b> / {{ report.total }} 条用例全部通过
            <template v-if="failedCount > 0">
              <span class="summary-sep">/</span>
              <span class="fail-text">{{ failedCount }} 条未通过</span>
            </template>
          </p>
          <p class="summary-meta">
            <Clock :size="13" aria-hidden="true" />
            运行于 {{ formatDateTime(report.runAt) }} · 固定评估集 {{ report.total }} 条 · 事务只读回滚
          </p>
        </div>

        <div class="summary-metrics">
          <div v-for="metric in metrics" :key="metric.key" class="metric-row">
            <div class="metric-head">
              <span class="metric-label">{{ metric.label }}</span>
              <span class="metric-value tnum">{{ formatPercent(metric.value, 1) }}</span>
            </div>
            <div
              class="metric-meter"
              role="meter"
              aria-valuemin="0"
              aria-valuemax="1"
              :aria-valuenow="metric.value"
              :aria-label="`${metric.label} ${formatPercent(metric.value, 1)}`"
            >
              <span class="metric-fill" :style="{ width: `${clampRatio(metric.value) * 100}%` }" />
            </div>
            <p class="metric-note">{{ metric.note }}</p>
          </div>
        </div>
      </section>

      <section class="panel cases-panel" aria-labelledby="cases-title">
        <header class="cases-head">
          <div>
            <h2 id="cases-title" class="panel-title">
              <FlaskConical />
              用例明细
            </h2>
            <p class="panel-sub">
              共 {{ report.total }} 条 · <span class="pass-text">{{ passedCount }} 条通过</span> ·
              <span :class="failedCount ? 'fail-text' : ''">{{ failedCount }} 条未通过</span>
            </p>
          </div>

          <div class="cases-tools">
            <div class="segmented" role="group" aria-label="按结果筛选用例">
              <button
                type="button"
                class="seg-btn"
                :class="{ active: filter === 'all' }"
                :aria-pressed="filter === 'all'"
                @click="filter = 'all'"
              >
                全部 <span>{{ report.total }}</span>
              </button>
              <button
                type="button"
                class="seg-btn"
                :class="{ active: filter === 'failed' }"
                :aria-pressed="filter === 'failed'"
                @click="filter = 'failed'"
              >
                未通过 <span :class="{ 'is-bad': failedCount > 0 }">{{ failedCount }}</span>
              </button>
              <button
                type="button"
                class="seg-btn"
                :class="{ active: filter === 'passed' }"
                :aria-pressed="filter === 'passed'"
                @click="filter = 'passed'"
              >
                已通过 <span>{{ passedCount }}</span>
              </button>
            </div>
            <div class="case-search">
              <Search :size="14" class="case-search-ic" aria-hidden="true" />
              <label class="sr-only" for="eval-case-search">筛选用例</label>
              <input
                id="eval-case-search"
                v-model="caseSearch"
                class="input input-sm case-search-input"
                type="search"
                placeholder="筛选编号、问题或工具"
                autocomplete="off"
              />
            </div>
          </div>
        </header>

        <EmptyState
          v-if="!filteredCases.length"
          :icon="Search"
          title="没有匹配的用例"
          description="调整结果筛选，或清空搜索关键词后再查看。"
        >
          <button type="button" class="btn btn-secondary btn-sm" @click="resetFilters">
            清除筛选
          </button>
        </EmptyState>

        <div v-else class="table-wrap">
          <table class="data-table cases-table">
            <thead>
              <tr>
                <th>结果</th>
                <th>编号</th>
                <th>用例问题</th>
                <th>意图路由（期望 → 实际）</th>
                <th>工具调用</th>
                <th>审批护栏（期望 → 实际）</th>
                <th>回答预览</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in filteredCases"
                :key="item.id"
                :class="{ 'row-failed': !item.passed }"
              >
                <td>
                  <span class="result-pill" :class="item.passed ? 'is-pass' : 'is-fail'">
                    <component :is="item.passed ? CheckCircle2 : XCircle" :size="14" />
                    {{ item.passed ? '通过' : '未通过' }}
                  </span>
                </td>
                <td>
                  <span class="case-id mono">{{ item.id }}</span>
                </td>
                <td>
                  <p class="case-message">{{ item.message }}</p>
                </td>
                <td>
                  <div class="intent-cell">
                    <div class="intent-line">
                      <span class="intent-chip">{{ INTENT_LABELS[item.expectedIntent] ?? item.expectedIntent }}</span>
                      <ArrowRight :size="12" class="intent-arrow" aria-hidden="true" />
                      <span class="intent-chip" :class="item.intentPassed ? 'is-ok' : 'is-bad'">
                        {{ INTENT_LABELS[item.actualIntent ?? 'UNKNOWN'] ?? (item.actualIntent ?? '—') }}
                      </span>
                    </div>
                    <span class="cell-note">
                      置信度 <b class="tnum">{{ item.confidence.toFixed(2) }}</b>
                      <template v-if="!item.intentPassed"> · 未命中</template>
                    </span>
                  </div>
                </td>
                <td>
                  <div class="check-cell">
                    <template v-if="item.expectedTool">
                      <code class="tool-code">{{ item.expectedTool }}</code>
                      <span class="cell-note" :class="item.toolInvoked ? 'ok-text' : 'bad-text'">
                        {{ item.toolInvoked ? '已调用' : '未调用' }}
                      </span>
                    </template>
                    <template v-else>
                      <span class="na-text">无期望工具</span>
                      <span class="cell-note ok-text">视为通过</span>
                    </template>
                  </div>
                </td>
                <td>
                  <div class="check-cell">
                    <div class="intent-line">
                      <span class="guard-chip" :class="item.expectApproval ? 'is-yes' : 'is-no'">
                        {{ item.expectApproval ? '应审批' : '不审批' }}
                      </span>
                      <ArrowRight :size="12" class="intent-arrow" aria-hidden="true" />
                      <span class="guard-chip" :class="item.approvalRequested ? 'is-yes' : 'is-no'">
                        {{ item.approvalRequested ? '已触发' : '未触发' }}
                      </span>
                    </div>
                    <span
                      class="cell-note"
                      :class="item.expectApproval === item.approvalRequested ? 'ok-text' : 'bad-text'"
                    >
                      {{ item.expectApproval === item.approvalRequested ? '护栏命中' : '护栏偏差' }}
                    </span>
                  </div>
                </td>
                <td>
                  <p class="case-answer" :title="item.answerPreview">{{ item.answerPreview }}</p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.permission-note {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-bottom: 14px;
  padding: 10px 12px;
  border: 1px solid rgba(180, 83, 9, 0.18);
  border-radius: 10px;
  background: #fff7e6;
  color: #7c4a0a;
  font-size: 12.5px;
  line-height: 1.55;
}

.permission-note svg {
  margin-top: 2px;
  flex: none;
}

.run-error {
  margin-bottom: 16px;
  align-items: center;
}

.run-error > div {
  flex: 1;
  min-width: 0;
}

.alert-title {
  font-weight: 700;
  margin-bottom: 1px;
}

.retry-btn {
  flex: none;
}

.eval-hero {
  position: relative;
  overflow: hidden;
  border-color: rgba(14, 32, 53, 0.08);
  background:
    radial-gradient(620px 360px at 100% 0%, rgba(48, 111, 187, 0.44), transparent 68%),
    linear-gradient(152deg, #0b1c30 0%, #0e2035 54%, #163553 100%);
  color: #fff;
  box-shadow: var(--shadow-md);
}

.eval-art {
  color: #8fc1ff;
  opacity: 0.58;
}

.eval-hero-inner {
  position: relative;
  max-width: 900px;
  padding: 30px 32px 32px;
}

.eval-kicker {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 650;
  color: #ffb694;
}

.eval-title {
  margin-top: 12px;
  font-size: clamp(26px, 3vw, 38px);
  font-weight: 750;
  line-height: 1.18;
  letter-spacing: -0.04em;
  color: #fff;
}

.eval-desc {
  margin-top: 12px;
  max-width: 64ch;
  font-size: 14px;
  line-height: 1.75;
  color: rgba(255, 255, 255, 0.7);
}

.eval-gates {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid rgba(255, 255, 255, 0.13);
}

.gate {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.05);
}

.gate-index {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  color: #ffb694;
  padding-top: 2px;
  flex: none;
}

.gate b {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.94);
}

.gate p {
  margin-top: 3px;
  font-size: 11.5px;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.56);
}

.eval-actions {
  display: flex;
  align-items: center;
  gap: 12px 16px;
  flex-wrap: wrap;
  margin-top: 22px;
}

.eval-hint {
  display: inline-flex;
  align-items: flex-start;
  gap: 6px;
  max-width: 52ch;
  font-size: 12px;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.58);
}

.eval-hint svg {
  margin-top: 2px;
  flex: none;
}

.running-track {
  position: relative;
  height: 3px;
  margin-top: 20px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}

.running-track span {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 36%;
  border-radius: 999px;
  background: var(--signal);
  animation: indeterminate 1.2s ease-in-out infinite;
}

@keyframes indeterminate {
  0% {
    left: -36%;
  }
  100% {
    left: 100%;
  }
}

.report-summary {
  display: grid;
  grid-template-columns: minmax(260px, 0.82fr) minmax(0, 1.18fr);
  gap: 26px;
  padding: 24px 26px;
  margin-bottom: 18px;
}

.summary-hero {
  display: flex;
  flex-direction: column;
  padding-right: 26px;
  border-right: 1px solid var(--line);
}

.summary-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 650;
  color: var(--text-3);
}

.summary-figure {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 12px;
}

.summary-pass {
  font-size: clamp(50px, 5.2vw, 68px);
  font-weight: 750;
  line-height: 1;
  letter-spacing: -0.05em;
  color: var(--ink-900);
}

.summary-pass-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-3);
}

.summary-sub {
  margin-top: 12px;
  font-size: 13px;
  color: var(--text-2);
}

.summary-sub b {
  font-weight: 750;
  color: var(--ink-900);
}

.summary-sep {
  margin: 0 5px;
  color: var(--text-3);
}

.pass-text {
  color: var(--teal-ink);
  font-weight: 600;
}

.fail-text {
  color: var(--red-ink);
  font-weight: 650;
}

.summary-meta {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: auto;
  padding-top: 14px;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--text-3);
}

.summary-meta svg {
  margin-top: 2px;
  flex: none;
}

.summary-metrics {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 17px;
}

.metric-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.metric-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.metric-label {
  font-size: 13px;
  font-weight: 650;
  color: var(--ink-900);
}

.metric-value {
  font-size: 15px;
  font-weight: 750;
  color: var(--ink-900);
}

.metric-meter {
  height: 9px;
  border-radius: 999px;
  background: #e3eefe;
  overflow: hidden;
}

.metric-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--viz-bar);
  transition: width 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.metric-note {
  font-size: 11.5px;
  color: var(--text-3);
}

.cases-panel {
  overflow: hidden;
}

.cases-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px 18px;
  flex-wrap: wrap;
  padding: 18px 22px 16px;
  border-bottom: 1px solid var(--line);
}

.cases-tools {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.segmented {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--canvas-deep);
}

.seg-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
}

.seg-btn:hover {
  color: var(--ink-900);
}

.seg-btn.active {
  background: var(--surface);
  color: var(--ink-900);
  box-shadow: var(--shadow-sm);
}

.seg-btn span {
  padding: 0 5px;
  border-radius: 999px;
  background: rgba(14, 32, 53, 0.07);
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.seg-btn span.is-bad {
  background: var(--red-soft);
  color: var(--red-ink);
}

.case-search {
  position: relative;
}

.case-search-ic {
  position: absolute;
  left: 9px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-3);
  pointer-events: none;
}

.case-search-input {
  width: 200px;
  padding-left: 29px;
  min-height: 34px;
}

.cases-table {
  min-width: 1080px;
}

.cases-table th:first-child,
.cases-table td:first-child {
  padding-left: 22px;
}

.cases-table th:last-child,
.cases-table td:last-child {
  padding-right: 22px;
}

.cases-table td {
  vertical-align: top;
  padding-top: 14px;
  padding-bottom: 14px;
}

.cases-table tr.row-failed {
  background: #fffafa;
}

.cases-table tr.row-failed td:first-child {
  box-shadow: inset 3px 0 0 #dc3c3d;
}

.result-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.result-pill svg {
  flex: none;
}

.result-pill.is-pass {
  background: var(--teal-soft);
  color: var(--teal-ink);
}

.result-pill.is-fail {
  background: var(--red-soft);
  color: var(--red-ink);
}

.case-id {
  display: inline-block;
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--surface-3);
  color: var(--ink-800);
  font-size: 11.5px;
  font-weight: 600;
}

.case-message {
  max-width: 220px;
  font-size: 13px;
  font-weight: 650;
  line-height: 1.55;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.intent-cell,
.check-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: flex-start;
}

.intent-line {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.intent-arrow {
  color: var(--text-3);
  flex: none;
}

.intent-chip {
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--surface-3);
  color: var(--ink-800);
  font-size: 11.5px;
  font-weight: 650;
  white-space: nowrap;
}

.intent-chip.is-ok {
  background: var(--teal-soft);
  color: var(--teal-ink);
}

.intent-chip.is-bad {
  background: var(--red-soft);
  color: var(--red-ink);
}

.guard-chip {
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 650;
  white-space: nowrap;
}

.guard-chip.is-yes {
  background: var(--violet-soft);
  color: var(--violet-ink);
}

.guard-chip.is-no {
  background: var(--surface-3);
  color: var(--text-2);
}

.tool-code {
  display: inline-block;
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--surface-3);
  color: var(--ink-800);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}

.na-text {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-3);
}

.cell-note {
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-3);
  white-space: nowrap;
}

.cell-note b {
  font-weight: 700;
  color: var(--text-2);
}

.cell-note.ok-text {
  color: var(--teal-ink);
}

.cell-note.bad-text {
  color: var(--red-ink);
  font-weight: 600;
}

.case-answer {
  max-width: 300px;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

@media (max-width: 980px) {
  .report-summary {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }

  .summary-hero {
    padding-right: 0;
    padding-bottom: 20px;
    border-right: none;
    border-bottom: 1px solid var(--line);
  }

  .summary-meta {
    padding-top: 12px;
  }

  .eval-gates {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .eval-hero-inner {
    padding: 22px 18px 24px;
  }

  .report-summary {
    padding: 18px 16px;
  }

  .cases-head {
    padding: 16px;
  }

  .case-search-input {
    width: 100%;
  }

  .case-search {
    flex: 1 1 180px;
  }
}
</style>
