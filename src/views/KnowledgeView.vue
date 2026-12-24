<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AlertCircle,
  BookOpenText,
  CheckCircle2,
  DatabaseZap,
  FileText,
  Info,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
} from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import TonePill from '@/components/TonePill.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import IsobarLines from '@/components/IsobarLines.vue'
import { api, errorMessage } from '@/lib/api'
import { canUseAdminActions, sessionState } from '@/lib/session'
import { toast } from '@/lib/toast'
import { formatDateTime, formatPercent } from '@/lib/format'
import type { Citation, ReindexResult } from '@/types/api'

const SUGGESTIONS = [
  '签收后多久可以退货',
  '退款一般多久到账',
  '智能手表保修多久',
  '发票怎么开',
  '订单发货后怎么查物流',
]
const TOP_K_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

const query = ref('')
const topK = ref(4)
const queryError = ref('')

const searching = ref(false)
const searchError = ref('')
const results = ref<Citation[] | null>(null)
const hasSearched = ref(false)
const lastQuery = ref('')
const lastTopK = ref(4)
let searchSeq = 0

const showReindexConfirm = ref(false)
const reindexing = ref(false)
const reindexResult = ref<ReindexResult | null>(null)
const reindexError = ref('')

const canAdmin = computed(() => canUseAdminActions())
const sessionLabel = computed(() => sessionState.current?.label ?? '未登录身份')
const reindexHint = computed(() => {
  if (!reindexError.value) return ''
  if (reindexError.value.includes('向量检索未启用')) {
    return '请在后端启用 AI_ENABLED=true 并配置 RAG_VECTOR_STORE=pgvector（或等效向量存储），重启服务后再试。'
  }
  return ''
})

function scoreWidth(score: number): string {
  const normalized = Math.max(0, Math.min(1, Number.isFinite(score) ? score : 0))
  return `${normalized * 100}%`
}

function scoreLabel(score: number): string {
  return Number.isFinite(score) ? score.toFixed(3) : '—'
}

function scorePercent(score: number): string {
  return formatPercent(Number.isFinite(score) ? score : 0, 1)
}

async function runSearch(preset?: string): Promise<void> {
  if (preset !== undefined) query.value = preset
  queryError.value = ''
  const trimmed = query.value.trim()
  if (!trimmed) {
    queryError.value = '请输入要检索的问题。'
    return
  }
  const k = Number(topK.value)
  if (!Number.isInteger(k) || k < 1 || k > 10) {
    queryError.value = 'topK 必须是 1~10 之间的整数。'
    return
  }

  const seq = ++searchSeq
  searching.value = true
  searchError.value = ''
  hasSearched.value = true
  lastQuery.value = trimmed
  lastTopK.value = k
  try {
    const response = await api.searchKnowledge({ query: trimmed, topK: k })
    if (seq !== searchSeq) return
    results.value = response
  } catch (error) {
    if (seq !== searchSeq) return
    results.value = []
    searchError.value = errorMessage(error)
  } finally {
    if (seq === searchSeq) searching.value = false
  }
}

function askReindex(): void {
  if (!canAdmin.value || reindexing.value) return
  reindexError.value = ''
  showReindexConfirm.value = true
}

async function confirmReindex(): Promise<void> {
  if (reindexing.value) return
  reindexing.value = true
  reindexError.value = ''
  try {
    const result = await api.reindexKnowledge()
    reindexResult.value = result
    showReindexConfirm.value = false
    toast.success(
      '向量索引重建完成',
      `已写入 ${result.documents} 篇文档、${result.segments} 个知识段落。`,
    )
  } catch (error) {
    showReindexConfirm.value = false
    reindexError.value = errorMessage(error)
    toast.error('重建索引失败', errorMessage(error))
  } finally {
    reindexing.value = false
  }
}
</script>

<template>
  <div class="knowledge-view">
    <PageHeader
      title="知识库"
      subtitle="按自然语言问题检索知识库片段，查看引用来源与相关度；管理员可重建向量索引。"
    />

    <div class="knowledge-layout">
      <div class="knowledge-main">
        <section class="panel search-panel" aria-labelledby="kb-search-title">
          <header class="search-head">
            <div>
              <h2 id="kb-search-title" class="panel-title">
                <Search />
                知识检索
              </h2>
              <p class="panel-sub">输入客户问题，返回带来源的引用片段；无命中时不会编造答案。</p>
            </div>
          </header>

          <form class="search-form" role="search" novalidate @submit.prevent="runSearch()">
            <div class="search-row">
              <div class="query-field">
                <label class="field-label" for="kb-query">检索问题 <span class="req">*</span></label>
                <div class="query-box">
                  <Search :size="17" class="query-ic" aria-hidden="true" />
                  <input
                    id="kb-query"
                    v-model="query"
                    class="input query-input"
                    :class="{ 'input-invalid': queryError }"
                    type="text"
                    placeholder="例如：签收后多久可以退货？"
                    autocomplete="off"
                    :aria-invalid="Boolean(queryError)"
                    @input="queryError = ''"
                  />
                </div>
              </div>

              <div class="topk-field">
                <label class="field-label" for="kb-topk">返回条数</label>
                <select id="kb-topk" v-model.number="topK" class="select topk-select">
                  <option v-for="option in TOP_K_OPTIONS" :key="option" :value="option">
                    topK = {{ option }}
                  </option>
                </select>
              </div>

              <button type="submit" class="btn btn-primary search-btn" :disabled="searching">
                <LoaderCircle v-if="searching" class="spin" />
                <Search v-else />
                {{ searching ? '检索中…' : '检索' }}
              </button>
            </div>

            <p v-if="queryError" class="field-error">{{ queryError }}</p>

            <div class="suggestions">
              <span class="suggestions-label">试试这些问题</span>
              <button
                v-for="suggestion in SUGGESTIONS"
                :key="suggestion"
                type="button"
                class="suggestion-chip"
                :disabled="searching"
                @click="runSearch(suggestion)"
              >
                {{ suggestion }}
              </button>
            </div>
          </form>
        </section>

        <section class="panel results-panel" aria-labelledby="kb-results-title">
          <header class="panel-head is-bordered">
            <div>
              <h2 id="kb-results-title" class="panel-title">
                <BookOpenText />
                检索结果
              </h2>
              <p class="panel-sub">
                <template v-if="hasSearched">
                  “{{ lastQuery }}” · topK = {{ lastTopK }}
                  <template v-if="!searching && results">· {{ results.length }} 条片段</template>
                </template>
                <template v-else>尚未检索</template>
              </p>
            </div>
            <TonePill v-if="results && !searching && !searchError" tone="blue" small>
              {{ results.length }} 条命中
            </TonePill>
          </header>

          <div class="results-body">
            <LoadingBlock v-if="searching" label="正在检索知识库片段…" />

            <div v-else-if="searchError" class="alert alert-danger" role="alert">
              <AlertCircle />
              <div>
                <p class="alert-title">知识检索失败</p>
                <p>{{ searchError }}</p>
              </div>
            </div>

            <EmptyState
              v-else-if="!hasSearched"
              :icon="BookOpenText"
              title="还没有检索"
              description="输入客户问题，或点击上方示例问题，查看知识片段与引用来源。"
            />

            <EmptyState
              v-else-if="!results || results.length === 0"
              :icon="Search"
              title="未找到相关知识片段"
              description="换一种问法，或检查知识文档是否包含相关内容；无命中时智能客服不会编造答案。"
            >
              <button type="button" class="btn btn-secondary btn-sm" @click="runSearch('')">
                <Search :size="14" />
                重新检索
              </button>
            </EmptyState>

            <div v-else class="result-list">
              <article
                v-for="(item, index) in results"
                :key="`${item.source}-${index}`"
                class="result-card"
              >
                <div class="result-rank tnum" aria-hidden="true">
                  {{ String(index + 1).padStart(2, '0') }}
                </div>
                <div class="result-main">
                  <header class="result-head">
                    <div class="result-title-wrap">
                      <h3 class="result-title">{{ item.title }}</h3>
                      <span class="result-source">
                        <FileText :size="12" aria-hidden="true" />
                        <span class="mono">{{ item.source }}</span>
                      </span>
                    </div>
                    <div class="result-score" :title="`相关度 ${scoreLabel(item.score)}（${scorePercent(item.score)}）`">
                      <span class="score-num tnum">{{ scoreLabel(item.score) }}</span>
                      <span class="score-label">相关度</span>
                    </div>
                  </header>

                  <div
                    class="score-meter"
                    role="meter"
                    aria-valuemin="0"
                    aria-valuemax="1"
                    :aria-valuenow="item.score"
                    :aria-label="`${item.title} 相关度 ${scoreLabel(item.score)}`"
                  >
                    <span class="score-fill" :style="{ width: scoreWidth(item.score) }" />
                  </div>

                  <blockquote class="result-snippet">{{ item.snippet }}</blockquote>

                  <footer class="result-foot">
                    <span>来源路径 <code>knowledge/{{ item.source }}</code></span>
                    <span class="tnum">排名 #{{ index + 1 }} / topK {{ lastTopK }}</span>
                  </footer>
                </div>
              </article>
            </div>
          </div>
        </section>
      </div>

      <aside class="knowledge-side">
        <section class="panel reindex-card" aria-labelledby="reindex-title">
          <IsobarLines class="reindex-art" />
          <div class="reindex-inner">
            <div class="reindex-head">
              <span class="reindex-icon" aria-hidden="true">
                <DatabaseZap :size="19" />
              </span>
              <TonePill tone="orange" small>ADMIN / SERVICE</TonePill>
            </div>
            <h2 id="reindex-title" class="reindex-title">向量索引</h2>
            <p class="reindex-desc">
              将 <code>knowledge/*.md</code> 按段落切片重新向量化并写入向量库，写入前会先清空现有向量。
            </p>
            <ul class="reindex-points">
              <li>
                <CheckCircle2 :size="14" aria-hidden="true" />
                需要启用 EmbeddingModel 与向量存储（如 pgvector）
              </li>
              <li>
                <CheckCircle2 :size="14" aria-hidden="true" />
                段落按空行切分，清洗后长度不足 12 的段落会被丢弃
              </li>
              <li>
                <CheckCircle2 :size="14" aria-hidden="true" />
                向量不可用或无结果时，检索自动降级为关键词匹配
              </li>
            </ul>

            <button
              type="button"
              class="btn btn-reindex btn-block"
              :disabled="!canAdmin || reindexing"
              :title="!canAdmin ? '仅管理员可重建向量索引' : '清空现有向量并重新向量化全部知识文档'"
              @click="askReindex"
            >
              <LoaderCircle v-if="reindexing" class="spin" />
              <RefreshCw v-else />
              {{ reindexing ? '正在重建索引…' : '重建向量索引' }}
            </button>
            <p v-if="!canAdmin" class="reindex-lock">
              <ShieldCheck :size="14" aria-hidden="true" />
              当前身份为{{ sessionLabel }}，仅管理员可重建索引。
            </p>

            <div v-if="reindexResult" class="reindex-result">
              <div class="reindex-result-head">
                <CheckCircle2 :size="15" aria-hidden="true" />
                最近一次重建完成
              </div>
              <dl class="reindex-stats">
                <div>
                  <dt>文档</dt>
                  <dd class="tnum">{{ reindexResult.documents }}</dd>
                </div>
                <div>
                  <dt>段落</dt>
                  <dd class="tnum">{{ reindexResult.segments }}</dd>
                </div>
                <div class="wide">
                  <dt>完成时间</dt>
                  <dd class="tnum">{{ formatDateTime(reindexResult.indexedAt) }}</dd>
                </div>
              </dl>
            </div>

            <div v-if="reindexError" class="reindex-error" role="alert">
              <AlertCircle :size="15" aria-hidden="true" />
              <div>
                <p>{{ reindexError }}</p>
                <p v-if="reindexHint" class="reindex-error-hint">{{ reindexHint }}</p>
              </div>
            </div>
          </div>
        </section>

        <section class="panel guide-card" aria-labelledby="guide-title">
          <header class="panel-head">
            <div>
              <h2 id="guide-title" class="panel-title">
                <Info />
                检索口径
              </h2>
            </div>
          </header>
          <ul class="guide-list">
            <li>每次返回 1~10 条片段，默认 topK=4；同一文档只保留得分最高的段落。</li>
            <li>向量检索最低分 0.5；向量不可用或无结果时回退关键词 / bigram 匹配。</li>
            <li>知识文档在应用启动时加载到内存，修改文档后需重启服务再重建索引。</li>
            <li>片段最长 320 字符；无有效词元或无命中时返回空数组。</li>
          </ul>
        </section>
      </aside>
    </div>

    <ConfirmDialog
      v-if="showReindexConfirm"
      title="重建向量索引？"
      message="将先清空现有向量，再把 knowledge/*.md 全部按段落向量化写入。重建期间知识检索可能降级为关键词匹配，耗时随文档数量增加，且需要后端已启用向量能力。"
      confirm-label="开始重建"
      tone="primary"
      icon="info"
      :loading="reindexing"
      @cancel="showReindexConfirm = false"
      @confirm="confirmReindex"
    />
  </div>
</template>

<style scoped>
.knowledge-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.68fr) minmax(300px, 1fr);
  gap: 18px;
  align-items: start;
}

.knowledge-main {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.knowledge-side {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.search-panel {
  padding: 20px 22px 18px;
}

.search-head {
  margin-bottom: 14px;
}

.search-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.search-row {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}

.query-field {
  flex: 1 1 320px;
  min-width: 0;
}

.query-box {
  position: relative;
}

.query-ic {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-3);
  pointer-events: none;
}

.query-input {
  padding-left: 37px;
  min-height: 42px;
  font-size: 14.5px;
}

.topk-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: none;
}

.topk-select {
  width: 122px;
  min-height: 42px;
  padding-top: 8px;
  padding-bottom: 8px;
  font-size: 13px;
}

.search-btn {
  min-height: 42px;
  padding: 0 20px;
}

.suggestions {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  padding-top: 2px;
}

.suggestions-label {
  font-size: 12px;
  color: var(--text-3);
  margin-right: 2px;
}

.suggestion-chip {
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 550;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    color 0.15s ease;
}

.suggestion-chip:hover:not(:disabled) {
  border-color: rgba(31, 111, 235, 0.3);
  background: var(--blue-soft);
  color: var(--blue-ink);
}

.suggestion-chip:disabled {
  opacity: 0.5;
}

.results-panel {
  overflow: hidden;
}

.results-body {
  padding: 18px 22px 22px;
}

.alert-title {
  font-weight: 700;
  margin-bottom: 2px;
}

.result-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.result-card {
  display: flex;
  align-items: flex-start;
  gap: 13px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 13px;
  background: var(--surface);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.result-card:hover {
  border-color: rgba(14, 32, 53, 0.2);
  box-shadow: var(--shadow-sm);
}

.result-rank {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--ink-900);
  color: #fff;
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 600;
  flex: none;
}

.result-main {
  flex: 1;
  min-width: 0;
}

.result-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.result-title-wrap {
  min-width: 0;
}

.result-title {
  font-size: 15px;
  font-weight: 750;
  line-height: 1.4;
  letter-spacing: -0.015em;
  color: var(--ink-900);
}

.result-source {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--text-3);
}

.result-source svg {
  flex: none;
}

.result-score {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  flex: none;
  line-height: 1.2;
}

.score-num {
  font-size: 16px;
  font-weight: 750;
  color: var(--ink-900);
}

.score-label {
  margin-top: 2px;
  font-size: 10.5px;
  color: var(--text-3);
}

.score-meter {
  height: 7px;
  margin-top: 10px;
  border-radius: 999px;
  background: #e3eefe;
  overflow: hidden;
}

.score-fill {
  display: block;
  height: 100%;
  min-width: 3px;
  border-radius: 999px;
  background: var(--viz-bar);
  transition: width 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.result-snippet {
  margin: 12px 0 0;
  padding: 10px 12px;
  border-left: 2px solid var(--viz-bar);
  border-radius: 0 9px 9px 0;
  background: var(--surface-2);
  font-size: 13px;
  line-height: 1.7;
  color: var(--text);
  overflow-wrap: anywhere;
}

.result-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  flex-wrap: wrap;
  margin-top: 10px;
  font-size: 11.5px;
  color: var(--text-3);
}

.result-foot code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--surface-3);
  font-family: var(--font-mono);
  font-size: 0.92em;
  color: var(--ink-800);
}

.reindex-card {
  position: relative;
  overflow: hidden;
  border-color: rgba(14, 32, 53, 0.08);
  background:
    radial-gradient(300px 200px at 100% 0%, rgba(48, 111, 187, 0.42), transparent 70%),
    linear-gradient(152deg, #0b1c30 0%, #0e2035 56%, #163553 100%);
  color: #fff;
  box-shadow: var(--shadow-md);
}

.reindex-art {
  color: #8fc1ff;
  opacity: 0.5;
}

.reindex-inner {
  position: relative;
  padding: 20px 20px 20px;
}

.reindex-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.reindex-icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.1);
  color: #b9d7ff;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.reindex-title {
  margin-top: 14px;
  font-size: 20px;
  font-weight: 750;
  letter-spacing: -0.025em;
  color: #fff;
}

.reindex-desc {
  margin-top: 7px;
  font-size: 13px;
  line-height: 1.7;
  color: rgba(255, 255, 255, 0.7);
}

.reindex-desc code {
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.1);
  font-family: var(--font-mono);
  font-size: 0.9em;
  color: #d7e8ff;
}

.reindex-points {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 15px;
  padding-top: 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.reindex-points li {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  font-size: 12.5px;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.72);
}

.reindex-points svg {
  margin-top: 2px;
  flex: none;
  color: #6fd6c5;
}

.btn-reindex {
  margin-top: 17px;
  min-height: 42px;
  background: var(--signal-strong);
  color: #fff;
  box-shadow: 0 12px 24px -14px rgba(0, 0, 0, 0.6);
}

.btn-reindex:hover:not(:disabled) {
  background: var(--signal-deep);
}

.reindex-lock {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.58);
}

.reindex-lock svg {
  margin-top: 2px;
  flex: none;
}

.reindex-result {
  margin-top: 15px;
  padding: 12px;
  border: 1px solid rgba(111, 214, 197, 0.28);
  border-radius: 11px;
  background: rgba(11, 143, 128, 0.16);
}

.reindex-result-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 700;
  color: #9ce8db;
}

.reindex-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px 14px;
  margin-top: 10px;
}

.reindex-stats .wide {
  grid-column: 1 / -1;
}

.reindex-stats dt {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.52);
}

.reindex-stats dd {
  margin-top: 1px;
  font-size: 18px;
  font-weight: 750;
  line-height: 1.25;
  color: #fff;
}

.reindex-stats .wide dd {
  font-size: 12.5px;
  font-weight: 600;
}

.reindex-error {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: 13px;
  padding: 10px 11px;
  border: 1px solid rgba(255, 154, 154, 0.32);
  border-radius: 10px;
  background: rgba(197, 48, 48, 0.26);
  color: #ffd3d3;
  font-size: 12px;
  line-height: 1.55;
}

.reindex-error > svg {
  margin-top: 2px;
  flex: none;
}

.reindex-error-hint {
  margin-top: 4px;
  color: #ffe9e9;
}

.guide-card {
  overflow: hidden;
}

.guide-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0 22px 20px;
}

.guide-list li {
  position: relative;
  padding-left: 14px;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-2);
}

.guide-list li::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--signal);
}

@media (max-width: 1040px) {
  .knowledge-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .knowledge-side {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    align-items: start;
  }
}

@media (max-width: 720px) {
  .knowledge-side {
    grid-template-columns: minmax(0, 1fr);
  }

  .search-panel,
  .results-body {
    padding-left: 16px;
    padding-right: 16px;
  }

  .search-btn {
    flex: 1 1 100%;
  }

  .topk-field {
    flex: 1;
  }

  .topk-select {
    width: 100%;
  }

  .result-card {
    padding: 13px;
  }

  .result-rank {
    width: 30px;
    height: 30px;
  }
}
</style>
