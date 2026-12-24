<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  DatabaseZap,
  Info,
  MessagesSquare,
  MessageSquareText,
  RefreshCw,
  Search,
} from '@lucide/vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import MessageThread from '@/components/MessageThread.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { api, errorMessage } from '@/lib/api'
import { toast } from '@/lib/toast'
import { formatDateTime, formatRelative } from '@/lib/format'
import type { TicketMessage, TicketStatus } from '@/types/api'

interface ConversationItem {
  conversationId: string
  ticketNo: string
  customerNo: string
  subject: string
  updatedAt: string
  status: TicketStatus
}

const route = useRoute()
const router = useRouter()

const conversations = ref<ConversationItem[]>([])
const listLoading = ref(true)
const listError = ref('')
const filterText = ref('')
const manualId = ref('')

const messages = ref<TicketMessage[]>([])
const messagesLoading = ref(false)
const messagesError = ref('')
const messagesLoadedFor = ref('')
const clearedAt = reactive<Record<string, string>>({})
const showClearConfirm = ref(false)
const clearing = ref(false)
const copied = ref(false)
let messageSeq = 0

const activeConversationId = computed(() => {
  const raw = route.query.conversationId
  return typeof raw === 'string' ? raw.trim() : ''
})

const activeConversation = computed(() =>
  conversations.value.find((item) => item.conversationId === activeConversationId.value),
)

const memoryClearedAt = computed(() =>
  activeConversationId.value ? clearedAt[activeConversationId.value] : undefined,
)

const filteredConversations = computed(() => {
  const keyword = filterText.value.trim().toLowerCase()
  if (!keyword) return conversations.value
  return conversations.value.filter((item) =>
    [item.conversationId, item.ticketNo, item.customerNo, item.subject]
      .join(' ')
      .toLowerCase()
      .includes(keyword),
  )
})

const missingConversation = computed(
  () => messagesError.value.includes('不存在') || messagesError.value.includes('未找到'),
)

watch(
  activeConversationId,
  (id) => {
    copied.value = false
    if (id) {
      void loadMessages(id)
    } else {
      messageSeq += 1
      messages.value = []
      messagesError.value = ''
      messagesLoadedFor.value = ''
      messagesLoading.value = false
    }
  },
  { immediate: true },
)

onMounted(() => {
  void loadConversations()
})

async function loadConversations(selectDefault = true): Promise<void> {
  listLoading.value = true
  listError.value = ''
  try {
    const result = await api.listTickets({ page: 0, size: 100 })
    const map = new Map<string, ConversationItem>()
    for (const ticket of result.items) {
      const existing = map.get(ticket.conversationId)
      if (!existing || ticket.updatedAt > existing.updatedAt) {
        map.set(ticket.conversationId, {
          conversationId: ticket.conversationId,
          ticketNo: ticket.ticketNo,
          customerNo: ticket.customerNo,
          subject: ticket.subject,
          updatedAt: ticket.updatedAt,
          status: ticket.status,
        })
      }
    }
    conversations.value = [...map.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    if (!activeConversationId.value && selectDefault && conversations.value.length) {
      selectConversation(conversations.value[0].conversationId)
    }
  } catch (error) {
    listError.value = errorMessage(error)
  } finally {
    listLoading.value = false
  }
}

async function loadMessages(id: string, silent = false): Promise<void> {
  const seq = ++messageSeq
  if (!silent) {
    messagesLoading.value = true
    messages.value = []
  }
  messagesError.value = ''
  try {
    const result = await api.getConversationMessages(id)
    if (seq !== messageSeq) return
    messages.value = result
    messagesLoadedFor.value = id
  } catch (error) {
    if (seq !== messageSeq) return
    messages.value = []
    messagesError.value = errorMessage(error)
    messagesLoadedFor.value = id
  } finally {
    if (seq === messageSeq) messagesLoading.value = false
  }
}

function selectConversation(id: string): void {
  const target = id.trim()
  if (!target) return
  if (activeConversationId.value === target) {
    void loadMessages(target)
    return
  }
  void router.replace({ path: '/conversations', query: { conversationId: target } })
}

function openManual(): void {
  const id = manualId.value.trim()
  if (!id) return
  manualId.value = ''
  selectConversation(id)
}

async function copyId(): Promise<void> {
  const id = activeConversationId.value
  if (!id) return
  try {
    await navigator.clipboard.writeText(id)
    copied.value = true
    toast.success('已复制会话 ID', id)
    window.setTimeout(() => {
      copied.value = false
    }, 1800)
  } catch {
    toast.error('复制失败', '请手动选中会话 ID 后复制。')
  }
}

async function confirmClear(): Promise<void> {
  const id = activeConversationId.value
  if (!id || clearing.value) return
  clearing.value = true
  try {
    await api.clearConversationMemory(id)
    clearedAt[id] = new Date().toISOString()
    showClearConfirm.value = false
    toast.success('会话记忆已清空', '历史消息仍保留，下一轮对话将不再携带短期上下文。')
    await loadMessages(id, true)
  } catch (error) {
    showClearConfirm.value = false
    toast.error('清空记忆失败', errorMessage(error))
  } finally {
    clearing.value = false
  }
}
</script>

<template>
  <div class="conversations-view">
    <PageHeader
      title="会话档案"
      subtitle="查看会话的持久化消息历史，并管理 LLM 短期记忆。此页不提供客户发起对话的入口。"
    />

    <div class="conversation-layout">
      <aside class="panel conv-list-panel" aria-label="会话列表">
        <header class="panel-head is-bordered">
          <div>
            <h2 class="panel-title">
              <MessagesSquare />
              会话列表
            </h2>
            <p class="panel-sub">来自工单关联会话，共 {{ conversations.length }} 个</p>
          </div>
          <button
            type="button"
            class="icon-btn"
            aria-label="刷新会话列表"
            title="刷新会话列表"
            :disabled="listLoading"
            @click="loadConversations(false)"
          >
            <RefreshCw :class="{ spin: listLoading }" />
          </button>
        </header>

        <div class="conv-list-tools">
          <div class="search-box">
            <Search :size="15" class="search-ic" aria-hidden="true" />
            <label class="sr-only" for="conv-filter">筛选会话</label>
            <input
              id="conv-filter"
              v-model="filterText"
              class="input input-sm search-input"
              type="text"
              placeholder="筛选客户号、工单号或会话 ID"
              autocomplete="off"
            />
          </div>
        </div>

        <div class="conv-list-body">
          <LoadingBlock v-if="listLoading && !conversations.length" label="正在加载会话…" />
          <EmptyState
            v-else-if="listError"
            :icon="AlertCircle"
            title="会话列表加载失败"
            :description="listError"
          >
            <button type="button" class="btn btn-secondary btn-sm" @click="loadConversations()">
              重试
            </button>
          </EmptyState>
          <EmptyState
            v-else-if="!filteredConversations.length"
            :icon="MessagesSquare"
            :title="filterText ? '没有匹配的会话' : '暂无可选会话'"
            :description="
              filterText
                ? '换一个关键词试试，或清除筛选查看全部会话。'
                : '创建工单后，关联会话会出现在这里；也可以输入 conversationId 直接打开。'
            "
          >
            <button
              v-if="filterText"
              type="button"
              class="btn btn-secondary btn-sm"
              @click="filterText = ''"
            >
              清除筛选
            </button>
          </EmptyState>

          <button
            v-for="conv in filteredConversations"
            :key="conv.conversationId"
            type="button"
            class="conv-item"
            :class="{ active: conv.conversationId === activeConversationId }"
            :aria-current="conv.conversationId === activeConversationId ? 'true' : undefined"
            @click="selectConversation(conv.conversationId)"
          >
            <span class="conv-item-top">
              <span class="conv-ticket mono">{{ conv.ticketNo }}</span>
              <StatusBadge :status="conv.status" small />
            </span>
            <span class="conv-subject">{{ conv.subject }}</span>
            <span class="conv-item-foot">
              <span class="conv-customer mono">{{ conv.customerNo }}</span>
              <span class="conv-time" :title="formatDateTime(conv.updatedAt)">
                {{ formatRelative(conv.updatedAt) }}
              </span>
            </span>
          </button>
        </div>

        <form class="conv-manual" @submit.prevent="openManual">
          <label class="field-label" for="manual-conv-id">直接打开会话 ID</label>
          <div class="manual-row">
            <input
              id="manual-conv-id"
              v-model="manualId"
              class="input input-sm"
              type="text"
              placeholder="输入 conversationId"
              autocomplete="off"
            />
            <button type="submit" class="btn btn-secondary btn-sm" :disabled="!manualId.trim()">
              打开
            </button>
          </div>
        </form>
      </aside>

      <section class="panel conv-main" aria-label="会话详情">
        <template v-if="activeConversationId">
          <header class="conv-main-head">
            <div class="conv-main-copy">
              <p class="conv-kicker">当前会话</p>
              <div class="conv-id-row">
                <h2 class="conv-id mono">{{ activeConversationId }}</h2>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label="复制会话 ID"
                  title="复制会话 ID"
                  @click="copyId"
                >
                  <Check v-if="copied" :size="15" />
                  <ClipboardCopy v-else :size="15" />
                </button>
              </div>

              <div v-if="activeConversation" class="conv-link-row">
                <RouterLink
                  class="inline-link"
                  :to="`/tickets/${encodeURIComponent(activeConversation.ticketNo)}`"
                >
                  {{ activeConversation.ticketNo }}
                  <ArrowUpRight :size="13" />
                </RouterLink>
                <span class="conv-dot">/</span>
                <span>
                  客户
                  <RouterLink
                    class="inline-link mono"
                    :to="{ path: '/orders', query: { customerNo: activeConversation.customerNo } }"
                  >
                    {{ activeConversation.customerNo }}
                  </RouterLink>
                </span>
                <span class="conv-dot">/</span>
                <StatusBadge :status="activeConversation.status" small />
              </div>
              <p v-else class="conv-orphan-note">
                未在当前工单列表中匹配到该会话的关联工单，仍可直接查看其消息历史。
              </p>
            </div>

            <div class="conv-actions">
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                :disabled="messagesLoading"
                @click="loadMessages(activeConversationId)"
              >
                <RefreshCw :size="14" :class="{ spin: messagesLoading }" />
                刷新消息
              </button>
              <button
                type="button"
                class="btn btn-outline-danger btn-sm"
                :disabled="clearing"
                @click="showClearConfirm = true"
              >
                <DatabaseZap :size="14" />
                清空短期记忆
              </button>
            </div>
          </header>

          <div class="memory-bar" :class="{ 'is-cleared': Boolean(memoryClearedAt) }">
            <component :is="memoryClearedAt ? CheckCircle2 : Info" :size="15" aria-hidden="true" />
            <p v-if="memoryClearedAt">
              短期记忆已清空（{{ formatDateTime(memoryClearedAt) }}）。下一次对话不会携带历史上下文；已持久化的历史消息不受影响。
            </p>
            <p v-else>
              短期记忆（Redis 或内存）用于下一轮对话上下文。清空只影响 LLM 短期记忆，不会删除工单、审批或已持久化的历史消息。
            </p>
          </div>

          <div class="conv-messages" :class="{ 'is-refreshing': messagesLoading && messages.length > 0 }">
            <LoadingBlock v-if="messagesLoading && !messages.length" label="正在加载消息历史…" />

            <EmptyState
              v-else-if="messagesError"
              :icon="AlertCircle"
              :title="missingConversation ? '会话不存在' : '消息历史加载失败'"
              :description="messagesError"
            >
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                @click="loadMessages(activeConversationId)"
              >
                <RefreshCw :size="14" />
                重试
              </button>
            </EmptyState>

            <EmptyState
              v-else-if="!messages.length"
              :icon="MessageSquareText"
              title="暂无消息记录"
              description="该会话还没有持久化消息。"
            />

            <MessageThread v-else :messages="messages" />
          </div>

          <footer class="conv-main-foot">
            <span>
              <Info :size="13" aria-hidden="true" />
              本页只提供消息历史查询与短期记忆清理，不提供客户侧对话入口。
            </span>
            <span v-if="messagesLoadedFor === activeConversationId" class="tnum">
              共 {{ messages.length }} 条持久化消息
            </span>
          </footer>
        </template>

        <EmptyState
          v-else
          :icon="MessagesSquare"
          title="选择一个会话开始查看"
          description="从左侧列表选择会话，或直接输入 conversationId 打开历史消息。"
        />
      </section>
    </div>

    <ConfirmDialog
      v-if="showClearConfirm && activeConversationId"
      title="清空短期对话记忆？"
      :message="`将清除会话 ${activeConversationId} 的 LLM 短期上下文（Redis 或内存）。工单、审批与已持久化的消息记录保持不变，下一次对话不会携带历史上下文。`"
      confirm-label="清空记忆"
      tone="danger"
      :loading="clearing"
      @cancel="showClearConfirm = false"
      @confirm="confirmClear"
    />
  </div>
</template>

<style scoped>
.conversation-layout {
  display: grid;
  grid-template-columns: 336px minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.conv-list-panel {
  position: sticky;
  top: calc(var(--topbar-h, 64px) + 18px);
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - var(--topbar-h, 64px) - 36px);
  min-height: 500px;
  overflow: hidden;
}

.conv-list-tools {
  padding: 12px 14px 10px;
}

.search-box {
  position: relative;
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

.conv-list-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 5px;
  min-height: 180px;
  padding: 2px 10px 12px;
  overflow-y: auto;
}

.conv-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  padding: 11px 12px;
  border: 1px solid transparent;
  border-radius: 11px;
  background: transparent;
  text-align: left;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.conv-item:hover {
  background: var(--surface-2);
}

.conv-item.active {
  border-color: rgba(31, 111, 235, 0.24);
  background: #f3f8fe;
  box-shadow: inset 3px 0 0 var(--blue);
}

.conv-item-top,
.conv-item-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.conv-ticket {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-3);
}

.conv-subject {
  font-size: 13px;
  font-weight: 650;
  line-height: 1.45;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.conv-customer {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-2);
}

.conv-time {
  font-size: 11.5px;
  color: var(--text-3);
  white-space: nowrap;
}

.conv-manual {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px 14px;
  border-top: 1px solid var(--line);
  background: var(--surface-2);
}

.manual-row {
  display: flex;
  gap: 6px;
}

.manual-row .input {
  flex: 1;
  min-width: 0;
}

.conv-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 500px;
  overflow: hidden;
}

.conv-main-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 20px 22px 16px;
  border-bottom: 1px solid var(--line);
}

.conv-main-copy {
  flex: 1 1 360px;
  min-width: 0;
}

.conv-kicker {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--text-3);
}

.conv-id-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}

.conv-id {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--ink-900);
  overflow-wrap: anywhere;
}

.conv-link-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-2);
}

.conv-dot {
  color: var(--text-3);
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

.conv-orphan-note {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-3);
}

.conv-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.memory-bar {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 16px 22px 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--surface-3);
  color: var(--text-2);
  font-size: 12.5px;
  line-height: 1.55;
}

.memory-bar svg {
  margin-top: 2px;
  flex: none;
}

.memory-bar p {
  overflow-wrap: anywhere;
}

.memory-bar.is-cleared {
  background: var(--amber-soft);
  color: var(--amber-ink);
}

.conv-messages {
  flex: 1;
  min-height: 300px;
  padding: 18px 22px 24px;
  transition: opacity 0.15s ease;
}

.conv-messages.is-refreshing {
  opacity: 0.6;
}

.conv-main-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  flex-wrap: wrap;
  padding: 12px 22px;
  border-top: 1px solid var(--line);
  background: var(--surface-2);
  font-size: 11.5px;
  color: var(--text-3);
}

.conv-main-foot span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

@media (max-width: 1024px) {
  .conversation-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .conv-list-panel {
    position: static;
    max-height: 430px;
    min-height: 0;
  }

  .conv-list-body {
    max-height: 250px;
  }
}

@media (max-width: 640px) {
  .conv-main-head,
  .conv-messages,
  .conv-main-foot {
    padding-left: 16px;
    padding-right: 16px;
  }

  .memory-bar {
    margin-left: 16px;
    margin-right: 16px;
  }
}
</style>
