<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AlertCircle,
  ArrowRight,
  Check,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  UserRound,
} from '@lucide/vue'
import BrandMark from '@/components/BrandMark.vue'
import IsobarLines from '@/components/IsobarLines.vue'
import TonePill from '@/components/TonePill.vue'
import {
  DEMO_IDENTITIES,
  connect,
  defaultName,
  isMockMode,
  sessionState,
  type ConnectorRole,
} from '@/lib/session'

type Choice = ConnectorRole

const route = useRoute()
const router = useRouter()

const initialExisting = sessionState.current
const existing = computed(() => sessionState.current)
const selected = ref<Choice>(initialExisting?.role ?? 'AGENT')
const customKey = ref('')
const customError = ref('')
const expired = computed(() => route.query.reason === 'expired')

const apiBaseLabel = computed(() => import.meta.env.VITE_API_BASE_URL || '/api/v1')

const redirectTarget = computed(() => {
  const value = route.query.redirect
  if (typeof value === 'string' && value.startsWith('/') && !value.startsWith('/login')) return value
  return '/'
})

function choose(role: Choice): void {
  selected.value = role
  customError.value = ''
}

function enter(): void {
  customError.value = ''
  if (selected.value === 'CUSTOM') {
    const key = customKey.value.trim()
    if (!key) {
      customError.value = '请填写 API Key 后再连接。'
      return
    }
    if (key === 'demo-admin-key') {
      connect({ key, role: 'ADMIN', name: 'local-admin' })
    } else if (key === 'demo-agent-key') {
      connect({ key, role: 'AGENT', name: 'local-agent' })
    } else {
      connect({ key, role: 'CUSTOM', name: defaultName('CUSTOM') })
    }
  } else {
    const identity = DEMO_IDENTITIES.find((item) => item.role === selected.value)
    if (!identity) return
    connect({ key: identity.key, role: identity.role, name: identity.name })
  }
  void router.push(redirectTarget.value)
}

function continueExisting(): void {
  void router.push(redirectTarget.value)
}
</script>

<template>
  <div class="login-page">
    <section class="login-stage" aria-label="Nimbus 调度台简介">
      <IsobarLines class="stage-art" />

      <RouterLink to="/login" class="stage-brand" aria-label="Nimbus 调度台">
        <BrandMark :size="40" variant="paper" />
        <span class="stage-brand-copy">
          <span class="stage-wordmark">Nimbus</span>
          <span class="stage-brand-sub">智能客服调度台</span>
        </span>
      </RouterLink>

      <div class="stage-hero">
        <p class="stage-kicker">
          <span class="stage-kicker-dot" aria-hidden="true" />
          Nimbus Dispatch
        </p>
        <h1 class="stage-title">把每一次对话，<br />稳稳接住。</h1>
        <p class="stage-desc">
          面向客服与运营团队的调度台。从工单分流、人工接管到敏感操作审批与智能服务质量，都在同一张桌面上完成。
        </p>
      </div>

      <div class="stage-footer">
        <div class="stage-pillars">
          <div class="pillar">
            <span class="pillar-bar is-orange" aria-hidden="true" />
            <p class="pillar-title">工单与接管</p>
            <p class="pillar-text">查看会话、人工回复、状态流转与 Agent 决策轨迹。</p>
          </div>
          <div class="pillar">
            <span class="pillar-bar is-blue" aria-hidden="true" />
            <p class="pillar-title">审批护栏</p>
            <p class="pillar-text">退款等敏感操作必须经人工审批后执行。</p>
          </div>
          <div class="pillar">
            <span class="pillar-bar is-teal" aria-hidden="true" />
            <p class="pillar-title">质量与用量</p>
            <p class="pillar-text">知识检索、固定评估集与 Token 成本一屏掌握。</p>
          </div>
        </div>
        <p class="stage-copy">Nimbus 智能客服 · 管理后台</p>
      </div>
    </section>

    <section class="login-panel">
      <div class="login-inner">
        <div v-if="existing && !expired" class="existing-card">
          <div class="existing-copy">
            <span class="existing-label">当前已连接</span>
            <span class="existing-value">{{ existing.label }} · {{ existing.name }}</span>
          </div>
          <button type="button" class="btn btn-dark btn-sm" @click="continueExisting">
            继续进入
            <ArrowRight />
          </button>
        </div>

        <header class="login-head">
          <h2 class="login-title">连接工作台</h2>
          <p class="login-sub">
            选择演示身份快速进入，或填写后端分配的 API Key。凭证仅保存在当前浏览器，用于
            <code>X-API-Key</code> 请求头。
          </p>
        </header>

        <div v-if="expired" class="alert alert-warn" role="alert">
          <AlertCircle />
          <span>上一次连接的凭证已失效，请重新选择身份或填写有效的 API Key。</span>
        </div>

        <form class="login-form" novalidate @submit.prevent="enter">
          <div class="choices" role="radiogroup" aria-label="选择连接身份">
            <button
              v-for="identity in DEMO_IDENTITIES"
              :key="identity.role"
              type="button"
              class="role-card"
              :class="{ selected: selected === identity.role }"
              role="radio"
              :aria-checked="selected === identity.role"
              @click="choose(identity.role)"
            >
              <span class="role-icon" :class="{ 'is-admin': identity.role === 'ADMIN' }">
                <ShieldCheck v-if="identity.role === 'ADMIN'" :size="19" />
                <UserRound v-else :size="19" />
              </span>
              <span class="role-body">
                <span class="role-top">
                  <span class="role-title">{{ identity.title }}</span>
                  <TonePill :tone="identity.role === 'ADMIN' ? 'orange' : 'blue'" small>
                    {{ identity.role }}
                  </TonePill>
                  <span class="role-radio" aria-hidden="true">
                    <Check v-if="selected === identity.role" :size="13" />
                  </span>
                </span>
                <span class="role-desc">{{ identity.description }}</span>
                <span class="role-meta">
                  <code class="role-key">{{ identity.key }}</code>
                  <span class="role-capabilities">{{ identity.abilities.join(' / ') }}</span>
                </span>
              </span>
            </button>

            <button
              type="button"
              class="role-card"
              :class="{ selected: selected === 'CUSTOM' }"
              role="radio"
              :aria-checked="selected === 'CUSTOM'"
              @click="choose('CUSTOM')"
            >
              <span class="role-icon is-custom">
                <KeyRound :size="19" />
              </span>
              <span class="role-body">
                <span class="role-top">
                  <span class="role-title">自定义凭证</span>
                  <TonePill tone="violet" small>CUSTOM</TonePill>
                  <span class="role-radio" aria-hidden="true">
                    <Check v-if="selected === 'CUSTOM'" :size="13" />
                  </span>
                </span>
                <span class="role-desc">
                  使用自己的 API Key 接入后端，实际权限由后端角色决定。
                </span>
              </span>
            </button>
          </div>

          <Transition name="reveal">
            <div v-if="selected === 'CUSTOM'" class="custom-box">
              <label class="field-label" for="custom-api-key">
                API Key <span class="req">*</span>
              </label>
              <div class="custom-input-wrap">
                <KeyRound :size="16" aria-hidden="true" />
                <input
                  id="custom-api-key"
                  v-model="customKey"
                  class="input custom-input"
                  :class="{ 'input-invalid': customError }"
                  type="password"
                  placeholder="输入后端配置的 X-API-Key"
                  autocomplete="off"
                  :aria-invalid="Boolean(customError)"
                  @input="customError = ''"
                />
              </div>
              <p v-if="customError" class="field-error">{{ customError }}</p>
              <p v-else-if="isMockMode" class="field-hint">
                演示环境同样校验 Key：可使用 demo-agent-key、demo-admin-key、demo-service-key
                或 demo-customer-key。
              </p>
              <p v-else class="field-hint">
                当前连接真实 API（{{ apiBaseLabel }}），请填写后端实际配置的 Key。
              </p>
            </div>
          </Transition>

          <button type="submit" class="btn btn-primary btn-lg btn-block enter-btn">
            进入工作台
            <ArrowRight />
          </button>
        </form>

        <div class="login-notes">
          <p class="login-note">
            <LockKeyhole :size="14" aria-hidden="true" />
            凭证仅保存在本机浏览器，不会上传到第三方。
          </p>
          <p class="login-note">
            <Sparkles :size="14" aria-hidden="true" />
            <template v-if="isMockMode">
              当前为演示环境：内置 Mock API 覆盖全部管理接口，无需启动 Java 后端。
            </template>
            <template v-else>
              当前连接真实 API：<code>{{ apiBaseLabel }}</code>，请求通过 Vite 代理或同源地址发送。
            </template>
          </p>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.login-page {
  display: grid;
  grid-template-columns: minmax(380px, 0.94fr) minmax(480px, 1.06fr);
  min-height: 100vh;
  background: var(--surface);
}

.login-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 36px;
  min-height: 100vh;
  padding: 38px clamp(28px, 4vw, 58px) 32px;
  overflow: hidden;
  background:
    radial-gradient(620px 420px at 6% 108%, rgba(237, 91, 43, 0.22), transparent 66%),
    linear-gradient(155deg, #0a1b2e 0%, #0e2035 46%, #143250 100%);
  color: #fff;
}

.stage-art {
  color: #8fc1ff;
  opacity: 0.7;
}

.stage-brand {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 11px;
  align-self: flex-start;
  border-radius: 10px;
}

.stage-brand-copy {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.stage-wordmark {
  font-size: 21px;
  font-weight: 750;
  letter-spacing: -0.035em;
}

.stage-brand-sub {
  margin-top: 3px;
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.56);
}

.stage-hero {
  position: relative;
  max-width: 520px;
  animation: fade-up 0.5s ease both;
}

.stage-kicker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 18px;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: #ffb694;
}

.stage-kicker-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--signal);
  box-shadow: 0 0 0 4px rgba(237, 91, 43, 0.22);
}

.stage-title {
  font-size: clamp(40px, 4.4vw, 62px);
  font-weight: 750;
  line-height: 1.1;
  letter-spacing: -0.045em;
  color: #fff;
}

.stage-desc {
  margin-top: 20px;
  max-width: 36ch;
  font-size: 15px;
  line-height: 1.8;
  color: rgba(255, 255, 255, 0.7);
}

.stage-footer {
  position: relative;
}

.stage-pillars {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
  padding-top: 20px;
  border-top: 1px solid rgba(255, 255, 255, 0.14);
}

.pillar-bar {
  display: block;
  width: 24px;
  height: 3px;
  margin-bottom: 10px;
  border-radius: 999px;
}

.pillar-bar.is-orange {
  background: var(--signal);
}
.pillar-bar.is-blue {
  background: #6aa9ff;
}
.pillar-bar.is-teal {
  background: #4cd0be;
}

.pillar-title {
  font-size: 13px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.94);
}

.pillar-text {
  margin-top: 5px;
  font-size: 11.5px;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.55);
}

.stage-copy {
  margin-top: 24px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.36);
}

.login-panel {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  min-height: 100vh;
  padding: 42px clamp(24px, 4vw, 64px);
  overflow-y: auto;
}

.login-inner {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
  max-width: 512px;
  margin: auto 0;
}

.existing-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px 10px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface-2);
}

.existing-copy {
  display: flex;
  flex-direction: column;
  line-height: 1.35;
  min-width: 0;
}

.existing-label {
  font-size: 11px;
  color: var(--text-3);
}

.existing-value {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-900);
}

.login-head {
  margin-top: 6px;
}

.login-title {
  font-size: clamp(26px, 2.6vw, 32px);
  font-weight: 750;
  line-height: 1.18;
  letter-spacing: -0.035em;
  color: var(--ink-900);
}

.login-sub {
  margin-top: 10px;
  max-width: 54ch;
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--text-2);
}

.login-sub code,
.login-note code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--surface-3);
  color: var(--ink-900);
  font-family: var(--font-mono);
  font-size: 0.9em;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 2px;
}

.choices {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.role-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
  padding: 14px 15px;
  border: 1.5px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
  text-align: left;
  transition:
    border-color 0.16s ease,
    background-color 0.16s ease,
    box-shadow 0.16s ease;
}

.role-card:hover {
  border-color: rgba(14, 32, 53, 0.3);
  background: var(--surface-2);
}

.role-card.selected {
  border-color: var(--signal-strong);
  background: #fffaf7;
  box-shadow: 0 0 0 3px rgba(237, 91, 43, 0.1);
}

.role-icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: var(--ink-900);
  color: #fff;
  flex: none;
}

.role-icon.is-admin {
  background: var(--signal-strong);
}

.role-icon.is-custom {
  background: var(--violet-soft);
  color: var(--violet-ink);
}

.role-body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;
  min-width: 0;
}

.role-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.role-title {
  font-size: 14.5px;
  font-weight: 750;
  color: var(--ink-900);
}

.role-radio {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  margin-left: auto;
  border: 1.5px solid var(--line-strong);
  border-radius: 50%;
  color: #fff;
  flex: none;
}

.role-card.selected .role-radio {
  border-color: var(--signal-strong);
  background: var(--signal-strong);
}

.role-desc {
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--text-2);
}

.role-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 1px;
}

.role-key {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--surface-3);
  color: var(--ink-800);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
}

.role-capabilities {
  font-size: 11px;
  color: var(--text-3);
}

.custom-box {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 13px 14px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface-2);
}

.custom-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.custom-input-wrap > svg {
  position: absolute;
  left: 12px;
  color: var(--text-3);
  pointer-events: none;
}

.custom-input {
  padding-left: 35px;
  background: var(--surface);
}

.enter-btn {
  margin-top: 2px;
}

.reveal-enter-active,
.reveal-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}

.reveal-enter-from,
.reveal-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

.login-notes {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 15px;
  border-top: 1px solid var(--line);
}

.login-note {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-3);
}

.login-note svg {
  margin-top: 2px;
  flex: none;
}

@media (max-width: 1023px) {
  .login-page {
    grid-template-columns: 1fr;
  }

  .login-stage {
    min-height: auto;
    padding: 26px 24px 28px;
    gap: 28px;
  }

  .stage-title {
    font-size: clamp(34px, 7vw, 46px);
  }

  .stage-footer {
    display: none;
  }

  .login-panel {
    min-height: auto;
    padding: 28px 20px 40px;
  }

  .login-inner {
    margin: 0 auto;
  }
}

@media (max-width: 520px) {
  .stage-pillars {
    display: none;
  }

  .role-card {
    padding: 12px;
  }

  .role-capabilities {
    display: none;
  }
}
</style>
