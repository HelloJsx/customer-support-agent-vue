<script setup lang="ts">
import { reactive, ref } from 'vue'
import { AlertCircle, LoaderCircle } from '@lucide/vue'
import ModalShell from './ModalShell.vue'
import { api, errorMessage } from '@/lib/api'
import {
  INTENT_LABELS,
  INTENT_OPTIONS,
  PRIORITY_LABELS,
  PRIORITY_OPTIONS,
} from '@/lib/format'
import type { Intent, Ticket, TicketPriority } from '@/types/api'

const emit = defineEmits<{ close: []; created: [ticket: Ticket] }>()

const form = reactive({
  customerNo: '',
  subject: '',
  description: '',
  intent: 'UNKNOWN' as Intent,
  priority: 'NORMAL' as TicketPriority,
  conversationId: '',
})

const errors = reactive<Record<string, string>>({})
const submitError = ref('')
const submitting = ref(false)

function clearError(field: string): void {
  errors[field] = ''
  submitError.value = ''
}

function validate(): boolean {
  errors.customerNo = ''
  errors.subject = ''
  errors.description = ''
  errors.conversationId = ''
  const customerNo = form.customerNo.trim()
  const subject = form.subject.trim()
  const conversationId = form.conversationId.trim()
  if (!customerNo) errors.customerNo = '请填写客户号'
  else if (customerNo.length > 64) errors.customerNo = '客户号不能超过 64 个字符'
  if (!subject) errors.subject = '请填写工单主题'
  else if (subject.length > 255) errors.subject = '主题不能超过 255 个字符'
  if (form.description.length > 4000) errors.description = '描述不能超过 4000 个字符'
  if (conversationId.length > 64) errors.conversationId = '会话 ID 不能超过 64 个字符'
  return !errors.customerNo && !errors.subject && !errors.description && !errors.conversationId
}

async function submit(): Promise<void> {
  if (submitting.value) return
  submitError.value = ''
  if (!validate()) return
  submitting.value = true
  try {
    const description = form.description.trim()
    const conversationId = form.conversationId.trim()
    const ticket = await api.createTicket({
      customerNo: form.customerNo.trim(),
      subject: form.subject.trim(),
      intent: form.intent,
      priority: form.priority,
      ...(description ? { description } : {}),
      ...(conversationId ? { conversationId } : {}),
    })
    emit('created', ticket)
  } catch (error) {
    submitError.value = errorMessage(error)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <ModalShell
    title="新建工单"
    subtitle="手动登记客户问题，可选将描述写入首条用户消息。"
    size="md"
    @close="emit('close')"
  >
    <form id="create-ticket-form" class="ticket-form" novalidate @submit.prevent="submit">
      <div class="form-row">
        <div class="field">
          <label class="field-label" for="create-customer-no">
            客户号 <span class="req">*</span>
          </label>
          <input
            id="create-customer-no"
            v-model="form.customerNo"
            class="input"
            :class="{ 'input-invalid': errors.customerNo }"
            type="text"
            maxlength="64"
            placeholder="例如 CUST-001"
            autocomplete="off"
            :aria-invalid="Boolean(errors.customerNo)"
            @input="clearError('customerNo')"
          />
          <span v-if="errors.customerNo" class="field-error">{{ errors.customerNo }}</span>
        </div>

        <div class="field">
          <label class="field-label" for="create-priority">优先级</label>
          <select id="create-priority" v-model="form.priority" class="select">
            <option v-for="priority in PRIORITY_OPTIONS" :key="priority" :value="priority">
              {{ PRIORITY_LABELS[priority] }}（{{ priority }}）
            </option>
          </select>
        </div>
      </div>

      <div class="field">
        <label class="field-label" for="create-subject">
          工单主题 <span class="req">*</span>
        </label>
        <input
          id="create-subject"
          v-model="form.subject"
          class="input"
          :class="{ 'input-invalid': errors.subject }"
          type="text"
          maxlength="255"
          placeholder="用一句话概括客户问题"
          :aria-invalid="Boolean(errors.subject)"
          @input="clearError('subject')"
        />
        <span v-if="errors.subject" class="field-error">{{ errors.subject }}</span>
      </div>

      <div class="field">
        <div class="label-row">
          <label class="field-label" for="create-description">问题描述</label>
          <span class="counter">{{ form.description.length }} / 4000</span>
        </div>
        <textarea
          id="create-description"
          v-model="form.description"
          class="textarea"
          :class="{ 'input-invalid': errors.description }"
          rows="4"
          maxlength="4000"
          placeholder="可选。填写后将作为首条 USER 消息写入会话，但不会自动触发 Agent 处理。"
          :aria-invalid="Boolean(errors.description)"
          @input="clearError('description')"
        />
        <span v-if="errors.description" class="field-error">{{ errors.description }}</span>
      </div>

      <div class="form-row">
        <div class="field">
          <label class="field-label" for="create-intent">意图</label>
          <select id="create-intent" v-model="form.intent" class="select">
            <option v-for="intent in INTENT_OPTIONS" :key="intent" :value="intent">
              {{ INTENT_LABELS[intent] }}（{{ intent }}）
            </option>
          </select>
          <span class="field-hint">留空时后端默认落库为 UNKNOWN。</span>
        </div>

        <div class="field">
          <label class="field-label" for="create-conversation">会话 ID</label>
          <input
            id="create-conversation"
            v-model="form.conversationId"
            class="input"
            :class="{ 'input-invalid': errors.conversationId }"
            type="text"
            maxlength="64"
            placeholder="留空自动生成 manual-&lt;uuid&gt;"
            autocomplete="off"
            :aria-invalid="Boolean(errors.conversationId)"
            @input="clearError('conversationId')"
          />
          <span v-if="errors.conversationId" class="field-error">{{ errors.conversationId }}</span>
        </div>
      </div>

      <div v-if="submitError" class="alert alert-danger" role="alert">
        <AlertCircle />
        <span>{{ submitError }}</span>
      </div>
    </form>

    <template #footer>
      <button type="button" class="btn btn-secondary" :disabled="submitting" @click="emit('close')">
        取消
      </button>
      <button type="submit" form="create-ticket-form" class="btn btn-primary" :disabled="submitting">
        <LoaderCircle v-if="submitting" class="spin" />
        {{ submitting ? '创建中…' : '创建工单' }}
      </button>
    </template>
  </ModalShell>
</template>

<style scoped>
.ticket-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

@media (max-width: 560px) {
  .form-row {
    grid-template-columns: 1fr;
  }
}
</style>
