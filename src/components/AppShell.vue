<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  BookOpenText,
  ChevronRight,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  MessagesSquare,
  PackageSearch,
  Search,
  ShieldCheck,
  Ticket,
  X,
} from '@lucide/vue'
import BrandMark from './BrandMark.vue'
import IsobarLines from './IsobarLines.vue'
import { isMockMode, sessionState } from '@/lib/session'
import { toast } from '@/lib/toast'

interface NavItem {
  label: string
  to: string
  icon: Component
  match: (path: string) => boolean
}

interface NavGroup {
  label: string
  items: NavItem[]
}

const route = useRoute()
const router = useRouter()
const mobileOpen = ref(false)
const quickQuery = ref('')

const navGroups: NavGroup[] = [
  {
    label: '调度',
    items: [
      { label: '总览', to: '/', icon: LayoutDashboard, match: (path) => path === '/' },
      { label: '工单中心', to: '/tickets', icon: Ticket, match: (path) => path.startsWith('/tickets') },
      { label: '审批中心', to: '/approvals', icon: ShieldCheck, match: (path) => path.startsWith('/approvals') },
    ],
  },
  {
    label: '业务',
    items: [
      { label: '会话档案', to: '/conversations', icon: MessagesSquare, match: (path) => path.startsWith('/conversations') },
      { label: '订单查询', to: '/orders', icon: PackageSearch, match: (path) => path.startsWith('/orders') },
    ],
  },
  {
    label: '智能运营',
    items: [
      { label: '知识库', to: '/knowledge', icon: BookOpenText, match: (path) => path.startsWith('/knowledge') },
      { label: '评估中心', to: '/evaluation', icon: FlaskConical, match: (path) => path.startsWith('/evaluation') },
      { label: '用量与成本', to: '/usage', icon: Gauge, match: (path) => path.startsWith('/usage') },
    ],
  },
]

const session = computed(() => sessionState.current)
const sectionLabel = computed(() => (typeof route.meta.section === 'string' ? route.meta.section : ''))
const pageTitle = computed(() => (typeof route.meta.title === 'string' ? route.meta.title : ''))
const avatarText = computed(() => (session.value?.name || 'N').slice(0, 1).toUpperCase())

watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false
  },
)

function submitQuickJump(): void {
  const value = quickQuery.value.trim()
  if (!value) return
  if (/^T[0-9A-Z-]+$/i.test(value) && value.length >= 2) {
    quickQuery.value = ''
    mobileOpen.value = false
    void router.push(`/tickets/${encodeURIComponent(value)}`)
    return
  }
  if (/^AP[0-9A-Z-]+$/i.test(value) && value.length >= 3) {
    quickQuery.value = ''
    mobileOpen.value = false
    void router.push({ path: '/approvals', query: { open: value } })
    return
  }
  toast.info('无法识别这个编号', '工单号以 T 开头（如 T20261224-482913），审批单号以 AP 开头。')
}
</script>

<template>
  <div class="shell">
    <aside class="rail" :class="{ 'is-open': mobileOpen }" aria-label="主导航">
      <IsobarLines class="rail-art" />
      <div class="rail-top">
        <RouterLink to="/" class="rail-brand" aria-label="Nimbus 调度台首页">
          <BrandMark :size="38" variant="paper" />
          <span class="rail-brand-copy">
            <span class="rail-wordmark">Nimbus</span>
            <span class="rail-sub">智能客服调度台</span>
          </span>
        </RouterLink>
        <button
          type="button"
          class="rail-close"
          aria-label="关闭导航"
          @click="mobileOpen = false"
        >
          <X :size="18" />
        </button>
      </div>

      <nav class="rail-nav">
        <div v-for="group in navGroups" :key="group.label" class="nav-group">
          <p class="nav-group-label">{{ group.label }}</p>
          <RouterLink
            v-for="item in group.items"
            :key="item.to"
            :to="item.to"
            class="nav-item"
            :class="{ active: item.match(route.path) }"
            :aria-current="item.match(route.path) ? 'page' : undefined"
          >
            <component :is="item.icon" :size="17" />
            <span>{{ item.label }}</span>
          </RouterLink>
        </div>
      </nav>

      <div class="rail-foot">
        <div class="rail-status">
          <span class="rail-status-dot" aria-hidden="true" />
          <div>
            <p class="rail-status-title">{{ isMockMode ? '演示数据源已连接' : '调度服务已连接' }}</p>
            <p class="rail-status-sub">
              {{ isMockMode ? '本地 Mock API · 状态保存在内存' : 'Nimbus Agent · 实时 API' }}
            </p>
          </div>
        </div>
        <p class="rail-version">调度台 v1.0</p>
      </div>
    </aside>

    <Transition name="scrim">
      <div v-if="mobileOpen" class="rail-scrim" aria-hidden="true" @click="mobileOpen = false" />
    </Transition>

    <div class="shell-main">
      <header class="topbar">
        <button
          type="button"
          class="icon-btn rail-toggle"
          aria-label="打开导航"
          @click="mobileOpen = true"
        >
          <Menu />
        </button>

        <div class="topbar-context">
          <template v-if="sectionLabel">
            <span class="context-section">{{ sectionLabel }}</span>
            <ChevronRight :size="13" aria-hidden="true" />
          </template>
          <span class="context-title">{{ pageTitle }}</span>
        </div>

        <form class="quick-jump" role="search" @submit.prevent="submitQuickJump">
          <Search :size="15" class="quick-icon" aria-hidden="true" />
          <input
            v-model="quickQuery"
            class="quick-input"
            type="text"
            placeholder="跳转工单号或审批单号"
            aria-label="按编号快速跳转工单或审批单"
            autocomplete="off"
          />
          <kbd class="quick-kbd">Enter</kbd>
        </form>

        <div class="topbar-right">
          <span class="env-pill" :class="isMockMode ? 'is-mock' : 'is-live'">
            <i aria-hidden="true" />
            {{ isMockMode ? '演示数据' : '实时 API' }}
          </span>
          <div v-if="session" class="identity" :title="`${session.label} · ${session.name}`">
            <span class="identity-avatar" :class="`role-${session.role.toLowerCase()}`">
              {{ avatarText }}
            </span>
            <span class="identity-copy">
              <span class="identity-name">{{ session.name }}</span>
              <span class="identity-role">{{ session.label }}</span>
            </span>
          </div>
          <RouterLink to="/login" class="btn btn-ghost btn-sm identity-switch" title="切换身份或 API Key">
            <LogOut />
            <span class="switch-label">切换身份</span>
          </RouterLink>
        </div>
      </header>

      <main class="shell-content">
        <RouterView v-slot="{ Component }">
          <Transition name="page" mode="out-in">
            <component :is="Component" :key="route.path" />
          </Transition>
        </RouterView>
      </main>
    </div>
  </div>
</template>

<style scoped>
.shell {
  min-height: 100vh;
}

.rail {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 50;
  display: flex;
  flex-direction: column;
  width: var(--sidebar-w, 256px);
  padding: 20px 14px 16px;
  background: var(--ink-900);
  color: #fff;
  overflow: hidden;
}

.rail-art {
  color: #8fc1ff;
  opacity: 0.55;
}

.rail-top {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 2px 6px 0;
}

.rail-brand {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
  border-radius: 10px;
}

.rail-brand-copy {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.rail-wordmark {
  font-size: 20px;
  font-weight: 750;
  letter-spacing: -0.035em;
}

.rail-sub {
  margin-top: 3px;
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.56);
  letter-spacing: 0.01em;
}

.rail-close {
  display: none;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: none;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}

.rail-nav {
  position: relative;
  flex: 1;
  margin-top: 22px;
  overflow-y: auto;
  padding-bottom: 12px;
}

.nav-group + .nav-group {
  margin-top: 18px;
}

.nav-group-label {
  padding: 0 12px;
  margin-bottom: 6px;
  font-size: 11.5px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.42);
  letter-spacing: 0.04em;
}

.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  margin-bottom: 2px;
  border-radius: 10px;
  color: rgba(255, 255, 255, 0.72);
  font-size: 13.5px;
  font-weight: 600;
  transition:
    background-color 0.15s ease,
    color 0.15s ease;
}

.nav-item svg {
  flex: none;
  opacity: 0.85;
}

.nav-item:hover {
  background: rgba(255, 255, 255, 0.07);
  color: #fff;
}

.nav-item.active {
  background: rgba(255, 255, 255, 0.11);
  color: #fff;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
}

.nav-item.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 9px;
  bottom: 9px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--signal);
}

.nav-item.active svg {
  color: #ffb08f;
  opacity: 1;
}

.rail-foot {
  position: relative;
  padding: 12px 12px 10px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.055);
}

.rail-status {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.rail-status-dot {
  width: 7px;
  height: 7px;
  margin-top: 5px;
  border-radius: 50%;
  background: #58d3a4;
  box-shadow: 0 0 0 3px rgba(88, 211, 164, 0.16);
  flex: none;
}

.rail-status-title {
  font-size: 12.5px;
  font-weight: 650;
  color: rgba(255, 255, 255, 0.9);
}

.rail-status-sub {
  margin-top: 1px;
  font-size: 11px;
  line-height: 1.45;
  color: rgba(255, 255, 255, 0.5);
}

.rail-version {
  margin-top: 9px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 10.5px;
  color: rgba(255, 255, 255, 0.38);
}

.shell-main {
  min-width: 0;
  margin-left: var(--sidebar-w, 256px);
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 16px;
  height: var(--topbar-h, 64px);
  padding: 0 28px;
  border-bottom: 1px solid var(--line);
  background: rgba(238, 243, 248, 0.86);
  backdrop-filter: blur(14px);
}

.rail-toggle {
  display: none;
}

.topbar-context {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  white-space: nowrap;
}

.context-section {
  color: var(--text-3);
}

.topbar-context svg {
  color: var(--text-3);
  flex: none;
}

.context-title {
  font-weight: 700;
  color: var(--ink-900);
}

.quick-jump {
  position: relative;
  display: flex;
  align-items: center;
  width: min(330px, 32vw);
  margin-left: auto;
}

.quick-icon {
  position: absolute;
  left: 11px;
  color: var(--text-3);
  pointer-events: none;
}

.quick-input {
  width: 100%;
  height: 36px;
  padding: 0 54px 0 34px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.74);
  color: var(--ink-900);
  font-size: 13px;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease,
    box-shadow 0.15s ease;
}

.quick-input::placeholder {
  color: var(--text-3);
}

.quick-input:hover {
  background: var(--surface);
  border-color: var(--line-strong);
}

.quick-input:focus {
  outline: none;
  background: var(--surface);
  border-color: var(--blue);
  box-shadow: 0 0 0 3px rgba(31, 111, 235, 0.13);
}

.quick-kbd {
  position: absolute;
  right: 8px;
  padding: 2px 6px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--surface);
  color: var(--text-3);
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.4;
  pointer-events: none;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: none;
}

.env-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.7);
  font-size: 11.5px;
  font-weight: 650;
  color: var(--text-2);
  white-space: nowrap;
}

.env-pill i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--teal);
}

.env-pill.is-mock i {
  background: var(--signal);
}

.identity {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.identity-avatar {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: var(--ink-900);
  color: #fff;
  font-size: 13px;
  font-weight: 750;
  flex: none;
}

.identity-avatar.role-admin {
  background: var(--signal-strong);
}

.identity-avatar.role-custom {
  background: var(--violet);
}

.identity-copy {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
  min-width: 0;
}

.identity-name {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-900);
  white-space: nowrap;
}

.identity-role {
  margin-top: 2px;
  font-size: 11px;
  color: var(--text-3);
}

.identity-switch {
  padding: 0 10px;
}

.shell-content {
  width: 100%;
  max-width: 1520px;
  margin: 0 auto;
  padding: 28px 32px 48px;
}

.rail-scrim {
  position: fixed;
  inset: 0;
  z-index: 45;
  background: rgba(7, 18, 32, 0.52);
}

.scrim-enter-active,
.scrim-leave-active {
  transition: opacity 0.2s ease;
}

.scrim-enter-from,
.scrim-leave-to {
  opacity: 0;
}

@media (max-width: 1180px) {
  .identity-copy {
    display: none;
  }

  .switch-label {
    display: none;
  }

  .identity-switch {
    width: 34px;
    padding: 0;
  }
}

@media (max-width: 1023px) {
  .rail {
    transform: translateX(-102%);
    transition: transform 0.24s cubic-bezier(0.2, 0.8, 0.2, 1);
    box-shadow: 24px 0 60px -20px rgba(7, 18, 32, 0.5);
  }

  .rail.is-open {
    transform: translateX(0);
  }

  .rail-close {
    display: inline-grid;
  }

  .shell-main {
    margin-left: 0;
  }

  .rail-toggle {
    display: inline-grid;
  }

  .topbar {
    padding: 0 20px;
  }

  .shell-content {
    padding: 24px 20px 40px;
  }
}

@media (max-width: 760px) {
  .quick-jump {
    width: 200px;
  }

  .env-pill {
    display: none;
  }
}

@media (max-width: 640px) {
  .topbar {
    gap: 10px;
    padding: 0 14px;
  }

  .quick-jump {
    display: none;
  }

  .topbar-context {
    flex: 1;
  }

  .shell-content {
    padding: 18px 14px 36px;
  }
}
</style>
