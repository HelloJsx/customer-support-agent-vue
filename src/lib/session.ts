import { computed, reactive } from 'vue'

export type ConnectorRole = 'AGENT' | 'ADMIN' | 'CUSTOM'

export interface Session {
  key: string
  role: ConnectorRole
  name: string
  label: string
}

const STORAGE_KEY = 'nimbus.dispatch.session.v1'

export const isMockMode = import.meta.env.VITE_USE_MOCK === 'true'

export const DEMO_IDENTITIES: Array<{
  role: Exclude<ConnectorRole, 'CUSTOM'>
  title: string
  name: string
  key: string
  description: string
  abilities: string[]
}> = [
  {
    role: 'AGENT',
    title: '客服坐席',
    name: 'local-agent',
    key: 'demo-agent-key',
    description: '处理工单、接管会话、人工回复与状态流转，并查看审批、订单、知识、评估与用量。',
    abilities: ['工单全流程', '人工接管 / 回复', '审批只读', '知识检索'],
  },
  {
    role: 'ADMIN',
    title: '管理员',
    name: 'local-admin',
    key: 'demo-admin-key',
    description: '拥有客服全部能力，并可执行审批决策、重建知识索引与运行固定评估集。',
    abilities: ['包含客服全部能力', '审批决策', '重建向量索引', '运行评估'],
  },
]

function readStoredSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Session>
    if (!parsed || typeof parsed.key !== 'string' || !parsed.key) return null
    if (parsed.role !== 'AGENT' && parsed.role !== 'ADMIN' && parsed.role !== 'CUSTOM') return null
    return {
      key: parsed.key,
      role: parsed.role,
      name: typeof parsed.name === 'string' && parsed.name ? parsed.name : defaultName(parsed.role),
      label: typeof parsed.label === 'string' && parsed.label ? parsed.label : roleLabel(parsed.role),
    }
  } catch {
    return null
  }
}

export function roleLabel(role: ConnectorRole): string {
  if (role === 'AGENT') return '客服坐席'
  if (role === 'ADMIN') return '管理员'
  return '自定义凭证'
}

export function defaultName(role: ConnectorRole): string {
  if (role === 'AGENT') return 'local-agent'
  if (role === 'ADMIN') return 'local-admin'
  return 'operator'
}

export const sessionState = reactive<{ current: Session | null }>({
  current: readStoredSession(),
})

/** 当前会话的展示标签（未登录时兜底），审批/知识/评估视图共用。 */
export const sessionLabel = computed(() => sessionState.current?.label ?? '未登录身份')

export function connect(input: { key: string; role: ConnectorRole; name?: string }): Session {
  const next: Session = {
    key: input.key.trim(),
    role: input.role,
    name: input.name?.trim() || defaultName(input.role),
    label: roleLabel(input.role),
  }
  sessionState.current = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // 浏览器禁用存储时仍允许当前会话使用
  }
  return next
}

export function disconnect(): void {
  sessionState.current = null
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

/** AGENT 明确不可用管理能力；CUSTOM 凭证的角色由后端决定，允许尝试。 */
export function canUseAdminActions(role: ConnectorRole | undefined = sessionState.current?.role): boolean {
  return role === 'ADMIN' || role === 'CUSTOM'
}
