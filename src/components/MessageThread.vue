<script setup lang="ts">
import { BookOpenText, Bot, Headset, Info, User } from '@lucide/vue'
import type { TicketMessage } from '@/types/api'
import {
  AGENT_LABELS,
  MESSAGE_ROLE_LABELS,
  formatFullDateTime,
  formatRelative,
} from '@/lib/format'

defineProps<{ messages: TicketMessage[] }>()

function authorName(message: TicketMessage): string {
  if (message.role === 'ASSISTANT') return 'AI 助手'
  return MESSAGE_ROLE_LABELS[message.role] ?? message.role
}

function agentLabel(name?: string): string {
  if (!name) return ''
  return AGENT_LABELS[name] ?? name
}

function iconFor(role: TicketMessage['role']) {
  if (role === 'USER') return User
  if (role === 'HUMAN_AGENT') return Headset
  return Bot
}
</script>

<template>
  <div class="thread">
    <template v-for="message in messages" :key="message.id">
      <div v-if="message.role === 'SYSTEM'" class="thread-system">
        <Info :size="14" aria-hidden="true" />
        <p>{{ message.content }}</p>
        <time :datetime="message.createdAt" :title="formatFullDateTime(message.createdAt)">
          {{ formatRelative(message.createdAt) }}
        </time>
      </div>

      <article
        v-else
        class="msg-row"
        :class="[`role-${message.role.toLowerCase()}`, { 'is-human': message.role === 'HUMAN_AGENT' }]"
      >
        <div class="msg-avatar" aria-hidden="true">
          <component :is="iconFor(message.role)" :size="15" />
        </div>
        <div class="msg-main">
          <header class="msg-meta">
            <span class="msg-author">{{ authorName(message) }}</span>
            <span v-if="message.agentName" class="agent-chip">{{ agentLabel(message.agentName) }}</span>
            <time :datetime="message.createdAt" :title="formatFullDateTime(message.createdAt)">
              {{ formatRelative(message.createdAt) }}
            </time>
          </header>
          <div class="msg-bubble">
            <p class="msg-content">{{ message.content }}</p>
            <div v-if="message.citations && message.citations.length" class="msg-citations">
              <div class="citations-head">
                <BookOpenText :size="13" aria-hidden="true" />
                引用 {{ message.citations.length }} 条知识片段
              </div>
              <div class="citation-list">
                <figure
                  v-for="(citation, index) in message.citations"
                  :key="`${citation.source}-${index}`"
                  class="citation"
                >
                  <figcaption>
                    <span class="citation-title">{{ citation.title }}</span>
                    <span class="citation-source mono">{{ citation.source }}</span>
                    <span
                      v-if="typeof citation.score === 'number'"
                      class="citation-score tnum"
                      :title="`相关度 ${citation.score}`"
                    >
                      {{ citation.score.toFixed(3) }}
                    </span>
                  </figcaption>
                  <blockquote>{{ citation.snippet }}</blockquote>
                </figure>
              </div>
            </div>
          </div>
        </div>
      </article>
    </template>
  </div>
</template>

<style scoped>
.thread {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.thread-system {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  gap: 8px;
  align-self: center;
  max-width: min(100%, 620px);
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--surface-3);
  color: var(--text-2);
  font-size: 12.5px;
  line-height: 1.55;
}

.thread-system svg {
  margin-top: 2px;
  flex: none;
  color: var(--text-3);
}

.thread-system p {
  min-width: 0;
  overflow-wrap: anywhere;
}

.thread-system time {
  flex: none;
  color: var(--text-3);
  white-space: nowrap;
  font-size: 11.5px;
}

.msg-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.msg-row.role-user {
  flex-direction: row-reverse;
}

.msg-avatar {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  margin-top: 2px;
  border-radius: 9px;
  background: var(--surface-3);
  color: var(--text-2);
  flex: none;
}

.role-user .msg-avatar {
  background: var(--blue-soft);
  color: var(--blue-ink);
}

.role-assistant .msg-avatar {
  background: var(--ink-900);
  color: #d7e8ff;
}

.is-human .msg-avatar {
  background: var(--teal-soft);
  color: var(--teal-ink);
}

.msg-main {
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-width: min(84%, 700px);
  min-width: 0;
}

.role-user .msg-main {
  align-items: flex-end;
}

.msg-meta {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--text-3);
  line-height: 1.4;
}

.role-user .msg-meta {
  flex-direction: row-reverse;
}

.msg-author {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-2);
}

.agent-chip {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--surface-3);
  color: var(--text-2);
  font-size: 11px;
  font-weight: 600;
}

.role-assistant .agent-chip {
  background: var(--blue-soft);
  color: var(--blue-ink);
}

.is-human .agent-chip {
  background: var(--teal-soft);
  color: var(--teal-ink);
}

.msg-bubble {
  padding: 10px 13px;
  border: 1px solid var(--line);
  border-radius: 14px;
  border-top-left-radius: 4px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  min-width: 0;
  max-width: 100%;
}

.role-user .msg-bubble {
  border-color: rgba(31, 111, 235, 0.14);
  border-radius: 14px;
  border-top-right-radius: 4px;
  background: #ecf3fe;
  box-shadow: none;
}

.is-human .msg-bubble {
  border-color: rgba(11, 143, 128, 0.2);
  background: #edf8f6;
  box-shadow: none;
}

.msg-content {
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--ink-900);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.msg-citations {
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px solid var(--line);
}

.citations-head {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 7px;
  font-size: 11.5px;
  font-weight: 650;
  color: var(--text-3);
}

.citation-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.citation {
  margin: 0;
  padding: 8px 10px;
  border-left: 2px solid var(--blue);
  border-radius: 0 9px 9px 0;
  background: var(--surface-2);
}

.citation figcaption {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  margin-bottom: 3px;
  font-size: 11.5px;
}

.citation-title {
  font-weight: 700;
  color: var(--ink-900);
}

.citation-source {
  color: var(--text-3);
  font-size: 11px;
}

.citation-score {
  margin-left: auto;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--blue-soft);
  color: var(--blue-ink);
  font-size: 10.5px;
  font-weight: 600;
}

.citation blockquote {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

@media (max-width: 560px) {
  .msg-main {
    max-width: calc(100% - 40px);
  }

  .thread-system {
    flex-wrap: wrap;
  }
}
</style>
