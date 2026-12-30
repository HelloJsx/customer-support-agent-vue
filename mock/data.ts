import type {
  Approval,
  ApprovalActionType,
  ApprovalStatus,
  Citation,
  EvaluationCase,
  Intent,
  MessageRole,
  Order,
  OrderStatus,
  Ticket,
  TicketMessage,
  TicketPriority,
  TicketStatus,
  TicketTrace,
} from '../src/types/api'

export type MockRole = 'CUSTOMER' | 'AGENT' | 'ADMIN' | 'SERVICE'

export interface Principal {
  name: string
  role: MockRole
  customerNo?: string
}

export const API_CLIENTS: Record<string, Principal> = {
  'demo-customer-key': { name: 'local-customer', role: 'CUSTOMER', customerNo: 'CUST-001' },
  'demo-agent-key': { name: 'local-agent', role: 'AGENT' },
  'demo-admin-key': { name: 'local-admin', role: 'ADMIN' },
}

export const SERVICE_CLIENTS: Record<string, Principal> = {
  'demo-service-key': { name: 'local-internal-service', role: 'SERVICE' },
}

export const BOOT_TIME = Date.now()

export function ago(minutes: number): string {
  return new Date(BOOT_TIME - minutes * 60_000).toISOString()
}

function pad(value: number | string, length: number): string {
  return String(value).padStart(length, '0')
}

export function pad12(value: number): string {
  return pad(value, 12)
}

export function ticketUuid(n: number): string {
  return `8a1b2c3d-4e5f-4789-abcd-${pad12(n)}`
}

export function conversationId(n: number): string {
  return `2f1c8b0e-1234-4abc-9def-${pad12(n)}`
}

export function approvalUuid(n: number): string {
  return `aa1b2c3d-4e5f-4789-abcd-${pad12(n)}`
}

function messageUuid(ticketN: number, index: number): string {
  return `9b2c3d4e-5f60-4789-abcd-${pad12(ticketN * 100 + index)}`
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export interface OrderRecord extends Order {
  createdAt: string
}

interface OrderSeed extends Order {
  createdMin: number
}

const ORDER_SEEDS: OrderSeed[] = [
  {
    orderNo: 'ORD-2026001',
    customerNo: 'CUST-001',
    status: 'DELIVERED',
    totalAmount: 399.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 智能音箱 x1',
    trackingNo: 'SF1234567890',
    carrier: '顺丰速运',
    paidAt: ago(5 * 24 * 60 + 12),
    deliveredAt: ago(2 * 24 * 60 + 45),
    createdMin: 5 * 24 * 60 + 8,
  },
  {
    orderNo: 'ORD-2026002',
    customerNo: 'CUST-001',
    status: 'SHIPPED',
    totalAmount: 259.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 降噪耳机 x1',
    trackingNo: 'YT9988776655',
    carrier: '圆通速递',
    paidAt: ago(3 * 24 * 60 + 20),
    createdMin: 3 * 24 * 60 + 16,
  },
  {
    orderNo: 'ORD-2026003',
    customerNo: 'CUST-001',
    status: 'PAID',
    totalAmount: 129.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 便携充电宝 x1',
    paidAt: ago(27 * 60),
    createdMin: 28 * 60,
  },
  {
    orderNo: 'ORD-2026004',
    customerNo: 'CUST-001',
    status: 'DELIVERED',
    totalAmount: 699.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 智能台灯 x1',
    trackingNo: 'SF2233445566',
    carrier: '顺丰速运',
    paidAt: ago(9 * 24 * 60 + 30),
    deliveredAt: ago(7 * 24 * 60 + 150),
    createdMin: 9 * 24 * 60 + 22,
  },
  {
    orderNo: 'ORD-2026005',
    customerNo: 'CUST-001',
    status: 'DELIVERED',
    totalAmount: 199.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 桌面支架 x1',
    trackingNo: 'SF1234567891',
    carrier: '顺丰速运',
    paidAt: ago(12 * 24 * 60 + 10),
    deliveredAt: ago(10 * 24 * 60 + 40),
    createdMin: 12 * 24 * 60 + 6,
  },
  {
    orderNo: 'ORD-2026010',
    customerNo: 'CUST-002',
    status: 'DELIVERED',
    totalAmount: 899.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 智能手表 x1',
    trackingNo: 'JD0099887766',
    carrier: '京东物流',
    paidAt: ago(5 * 24 * 60 + 40),
    deliveredAt: ago(3 * 24 * 60 + 25),
    createdMin: 5 * 24 * 60 + 36,
  },
  {
    orderNo: 'ORD-2026011',
    customerNo: 'CUST-002',
    status: 'SHIPPED',
    totalAmount: 459.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 智能音箱 Pro x1',
    trackingNo: 'SF2233445577',
    carrier: '顺丰速运',
    paidAt: ago(2 * 24 * 60 + 15),
    createdMin: 2 * 24 * 60 + 12,
  },
  {
    orderNo: 'ORD-2026012',
    customerNo: 'CUST-002',
    status: 'CANCELLED',
    totalAmount: 59.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 数据线 x1',
    paidAt: ago(14 * 24 * 60 + 80),
    createdMin: 14 * 24 * 60 + 70,
  },
  {
    orderNo: 'ORD-2026020',
    customerNo: 'CUST-003',
    status: 'DELIVERED',
    totalAmount: 329.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 桌面风扇 x1',
    trackingNo: 'YT5566778899',
    carrier: '圆通速递',
    paidAt: ago(6 * 24 * 60 + 50),
    deliveredAt: ago(4 * 24 * 60 + 20),
    createdMin: 6 * 24 * 60 + 44,
  },
  {
    orderNo: 'ORD-2026021',
    customerNo: 'CUST-004',
    status: 'REFUNDING',
    totalAmount: 189.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 智能插座 x2',
    trackingNo: 'SF6677889900',
    carrier: '顺丰速运',
    paidAt: ago(8 * 24 * 60 + 30),
    deliveredAt: ago(6 * 24 * 60 + 15),
    createdMin: 8 * 24 * 60 + 26,
  },
  {
    orderNo: 'ORD-2026022',
    customerNo: 'CUST-004',
    status: 'DELIVERED',
    totalAmount: 399.0,
    currency: 'CNY',
    itemSummary: 'Nimbus 智能音箱 x1',
    trackingNo: 'SF8899001122',
    carrier: '顺丰速运',
    paidAt: ago(6 * 24 * 60 + 10),
    deliveredAt: ago(5 * 24 * 60 + 30),
    createdMin: 6 * 24 * 60 + 6,
  },
]

export function createOrders(): OrderRecord[] {
  return ORDER_SEEDS.map((seed) => {
    const { createdMin, ...order } = seed
    return { ...order, createdAt: ago(createdMin) }
  })
}

// ---------------------------------------------------------------------------
// Tickets
// ---------------------------------------------------------------------------

interface SeedMessage {
  role: MessageRole
  content: string
  agentName?: string
  citations?: Citation[]
  atMin: number
}

interface TicketSeed {
  n: number
  ticketNo: string
  customerNo: string
  subject: string
  intent: Intent
  status: TicketStatus
  priority: TicketPriority
  createdMin: number
  updatedMin: number
  closedMin?: number
  assignee?: string
  resolution?: string
  humanHandled?: boolean
  handledBy?: string
  orderNo?: string
  messages: SeedMessage[]
}

const WARRANTY_CITATION: Citation = {
  source: 'warranty.md',
  title: '保修与售后政策',
  snippet: 'Nimbus 自营硬件产品自签收之日起提供 12 个月有限保修，智能手表和智能音箱的主机保修期为 18 个月。',
  score: 0.892,
}

const INVOICE_CITATION: Citation = {
  source: 'faq.md',
  title: 'Nimbus 智选常见问题',
  snippet: '订单签收后可在“我的订单 - 申请发票”中开具电子普通发票，支持个人或企业抬头。',
  score: 0.874,
}

const MEMBER_CITATION: Citation = {
  source: 'faq.md',
  title: 'Nimbus 智选常见问题',
  snippet: '会员等级根据近 12 个月有效消费金额自动计算，无需手动申请。',
  score: 0.863,
}

const TICKET_SEEDS: TicketSeed[] = [
  {
    n: 15,
    ticketNo: 'T20261224-902135',
    customerNo: 'CUST-002',
    subject: '优惠券为什么用不了',
    intent: 'KNOWLEDGE',
    status: 'PENDING',
    priority: 'NORMAL',
    createdMin: 24,
    updatedMin: 24,
    messages: [
      {
        role: 'USER',
        content: '为什么我的满减优惠券下单时用不了？明明显示还在有效期内。',
        atMin: 24,
      },
    ],
  },
  {
    n: 1,
    ticketNo: 'T20261224-482913',
    customerNo: 'CUST-001',
    subject: '我的订单 ORD-2026001 想退款',
    intent: 'REFUND',
    status: 'WAITING_APPROVAL',
    priority: 'NORMAL',
    createdMin: 36,
    updatedMin: 14,
    assignee: 'human-queue',
    orderNo: 'ORD-2026001',
    messages: [
      {
        role: 'USER',
        content: '你好，我的订单 ORD-2026001 是 12 月 22 日签收的，现在不想要了，想申请退款。',
        atMin: 36,
      },
      {
        role: 'ASSISTANT',
        agentName: 'REFUND',
        content:
          '已为您核对订单 ORD-2026001（Nimbus 智能音箱 x1，实付 ¥399.00）。签收后 7 天内且商品保持完好，符合无理由退货条件。退款需要人工审批，我已生成退款草稿并提交审批单 AP20261224-731905。',
        atMin: 35,
      },
      {
        role: 'SYSTEM',
        content: '退款申请已提交人工审批（AP20261224-731905），审批通过后将原路退回 ¥399.00。',
        atMin: 14,
      },
    ],
  },
  {
    n: 17,
    ticketNo: 'T20261224-561284',
    customerNo: 'CUST-001',
    subject: '智能台灯怎么连接 App',
    intent: 'KNOWLEDGE',
    status: 'PENDING',
    priority: 'LOW',
    createdMin: 58,
    updatedMin: 58,
    messages: [
      {
        role: 'USER',
        content: '刚买的智能台灯怎么连接 Nimbus App？说明书弄丢了。',
        atMin: 58,
      },
    ],
  },
  {
    n: 2,
    ticketNo: 'T20261224-517246',
    customerNo: 'CUST-002',
    subject: '订单 ORD-2026010 申请退款',
    intent: 'REFUND',
    status: 'WAITING_APPROVAL',
    priority: 'HIGH',
    createdMin: 68,
    updatedMin: 20,
    assignee: 'human-queue',
    orderNo: 'ORD-2026010',
    messages: [
      {
        role: 'USER',
        content: '订单 ORD-2026010 的智能手表充不进电，尝试换线也不行，我要退款。',
        atMin: 68,
      },
      {
        role: 'ASSISTANT',
        agentName: 'REFUND',
        content:
          '已核对订单 ORD-2026010（Nimbus 智能手表 x1，实付 ¥899.00）。签收后 2 天内出现性能故障，符合退款条件。已创建退款草稿并提交审批单 AP20261224-648210。',
        atMin: 67,
      },
      {
        role: 'SYSTEM',
        content: '退款申请已提交人工审批（AP20261224-648210），审批通过后将原路退回 ¥899.00。',
        atMin: 20,
      },
    ],
  },
  {
    n: 3,
    ticketNo: 'T20261224-639105',
    customerNo: 'CUST-001',
    subject: '订单 ORD-2026002 物流三天没更新',
    intent: 'ORDER',
    status: 'IN_PROGRESS',
    priority: 'NORMAL',
    createdMin: 74,
    updatedMin: 22,
    assignee: 'local-agent',
    humanHandled: true,
    handledBy: 'local-agent',
    orderNo: 'ORD-2026002',
    messages: [
      {
        role: 'USER',
        content: '订单 ORD-2026002 的物流三天没更新了，能帮我查一下吗？',
        atMin: 74,
      },
      {
        role: 'ASSISTANT',
        agentName: 'ORDER',
        content:
          '已查询订单 ORD-2026002：圆通速递 YT9988776655，包裹已揽收，运输中。物流轨迹通常在实际揽收后 2 到 6 小时内更新，您的情况已记录，建议稍后再次查看。',
        atMin: 73,
      },
      {
        role: 'SYSTEM',
        content: '客服 local-agent 已接管会话，AI 自动回复已暂停。',
        atMin: 64,
      },
      {
        role: 'HUMAN_AGENT',
        agentName: 'local-agent',
        content:
          '您好，我是人工客服。已联系圆通确认包裹目前在转运中心，预计明天送达，我会持续为您跟进。',
        atMin: 22,
      },
    ],
  },
  {
    n: 4,
    ticketNo: 'T20261224-704382',
    customerNo: 'CUST-003',
    subject: '连续三次退款被拒，要求主管介入',
    intent: 'ESCALATION',
    status: 'ESCALATED',
    priority: 'URGENT',
    createdMin: 108,
    updatedMin: 88,
    messages: [
      {
        role: 'USER',
        content: '我已经连续三次申请退款都被拒绝了，转人工也没有解决，请你们主管联系我！',
        atMin: 108,
      },
      {
        role: 'ASSISTANT',
        agentName: 'ESCALATION',
        content:
          '很抱歉给您带来困扰。已为您升级至高级客服并标记为紧急，工单会优先由主管处理，请保持联系方式畅通。',
        atMin: 107,
      },
    ],
  },
  {
    n: 16,
    ticketNo: 'T20261224-473901',
    customerNo: 'CUST-004',
    subject: '收到的音箱有划痕，要求换货',
    intent: 'ORDER',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    createdMin: 128,
    updatedMin: 75,
    assignee: 'local-admin',
    humanHandled: true,
    handledBy: 'local-admin',
    orderNo: 'ORD-2026022',
    messages: [
      {
        role: 'USER',
        content: '收到的 Nimbus 智能音箱表面有明显划痕，我要换货。',
        atMin: 128,
      },
      {
        role: 'ASSISTANT',
        agentName: 'ORDER',
        content:
          '非常抱歉给您带来不好的体验。签收后 7 天内出现质量问题可以申请换货，需要人工核实照片与配件情况，已为您转接人工客服。',
        atMin: 127,
      },
      {
        role: 'SYSTEM',
        content: '管理员 local-admin 已接管会话，AI 自动回复已暂停。',
        atMin: 116,
      },
      {
        role: 'HUMAN_AGENT',
        agentName: 'local-admin',
        content: '您好，我是值班管理员。请上传划痕部位的照片和包装配件照片，核实后我会为您安排换货。',
        atMin: 77,
      },
      {
        role: 'USER',
        content: '照片已经发到客服邮箱了，麻烦尽快处理。',
        atMin: 75,
      },
    ],
  },
  {
    n: 5,
    ticketNo: 'T20261224-136820',
    customerNo: 'CUST-001',
    subject: '耳机保修期是多久',
    intent: 'KNOWLEDGE',
    status: 'RESOLVED',
    priority: 'LOW',
    createdMin: 132,
    updatedMin: 86,
    closedMin: 86,
    resolution: '已引用保修政策回复：主机保修 12 个月。',
    messages: [
      {
        role: 'USER',
        content: 'Nimbus 耳机的保修期是多久？',
        atMin: 132,
      },
      {
        role: 'ASSISTANT',
        agentName: 'KNOWLEDGE',
        content:
          '根据保修政策，Nimbus 自营硬件产品自签收之日起提供 12 个月有限保修，充电线等配件保修 3 个月；正常使用下的硬件故障可免费维修或更换。',
        citations: [WARRANTY_CITATION],
        atMin: 131,
      },
      {
        role: 'SYSTEM',
        content: '工单已解决：已引用保修政策回复，客户未继续追问。',
        atMin: 86,
      },
    ],
  },
  {
    n: 6,
    ticketNo: 'T20261224-274956',
    customerNo: 'CUST-004',
    subject: '下单三天仍未发货',
    intent: 'ORDER',
    status: 'PENDING',
    priority: 'HIGH',
    createdMin: 151,
    updatedMin: 151,
    messages: [
      {
        role: 'USER',
        content: '我 12 月 21 日下的单，到现在三天了还没发货，能催一下吗？',
        atMin: 151,
      },
    ],
  },
  {
    n: 7,
    ticketNo: 'T20261224-395011',
    customerNo: 'CUST-001',
    subject: '想修改订单 ORD-2026003 的收货地址',
    intent: 'ORDER',
    status: 'PENDING',
    priority: 'NORMAL',
    createdMin: 169,
    updatedMin: 162,
    orderNo: 'ORD-2026003',
    messages: [
      {
        role: 'USER',
        content: '订单 ORD-2026003 还没发货，我想把收货地址改到公司，可以吗？',
        atMin: 169,
      },
      {
        role: 'ASSISTANT',
        agentName: 'ORDER',
        content:
          '订单 ORD-2026003 当前已支付、尚未发货。修改收货地址属于敏感操作，已生成修改申请审批单 AP20261223-390217，等待人工审核。',
        atMin: 168,
      },
      {
        role: 'SYSTEM',
        content: '审批单 AP20261223-390217 已取消：客户已撤销修改申请。',
        atMin: 162,
      },
    ],
  },
  {
    n: 8,
    ticketNo: 'T20261224-820463',
    customerNo: 'CUST-002',
    subject: '发票怎么开',
    intent: 'KNOWLEDGE',
    status: 'RESOLVED',
    priority: 'LOW',
    createdMin: 196,
    updatedMin: 172,
    closedMin: 172,
    resolution: '已回复电子发票申请入口与开票时效。',
    messages: [
      {
        role: 'USER',
        content: '买了音箱，发票怎么开？',
        atMin: 196,
      },
      {
        role: 'ASSISTANT',
        agentName: 'KNOWLEDGE',
        content:
          '订单签收后可在“我的订单 - 申请发票”中开具电子普通发票，支持个人或企业抬头；发票金额以实际支付金额为准，不含优惠券抵扣部分。',
        citations: [INVOICE_CITATION],
        atMin: 195,
      },
      {
        role: 'SYSTEM',
        content: '工单已解决：已回复电子发票申请入口与开票时效。',
        atMin: 172,
      },
    ],
  },
  {
    n: 9,
    ticketNo: 'T20261224-741208',
    customerNo: 'CUST-001',
    subject: '台灯已经拆封，还能退吗',
    intent: 'REFUND',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    createdMin: 262,
    updatedMin: 100,
    assignee: 'local-agent',
    resolution: '人工审批驳回：已拆封使用且非质量问题，不符合 7 天无理由退货',
    orderNo: 'ORD-2026004',
    messages: [
      {
        role: 'USER',
        content: '台灯已经拆封用了一周，现在还能退吗？',
        atMin: 262,
      },
      {
        role: 'ASSISTANT',
        agentName: 'REFUND',
        content:
          '订单 ORD-2026004 已签收超过 7 天且商品已拆封，无理由退货可能不适用。我仍为您提交人工审核，审批单号 AP20261223-482731。',
        atMin: 261,
      },
      {
        role: 'SYSTEM',
        content: '人工审批驳回：已拆封使用且非质量问题，不符合 7 天无理由退货。退款单已关闭。',
        atMin: 100,
      },
    ],
  },
  {
    n: 10,
    ticketNo: 'T20261224-659330',
    customerNo: 'CUST-002',
    subject: '智能手表充电异常，要求换新',
    intent: 'ESCALATION',
    status: 'ESCALATED',
    priority: 'HIGH',
    createdMin: 305,
    updatedMin: 240,
    messages: [
      {
        role: 'USER',
        content: '智能手表充不进电，我已经申请换新两次都被驳回，要求升级处理。',
        atMin: 305,
      },
      {
        role: 'ASSISTANT',
        agentName: 'ESCALATION',
        content: '已记录您的情况并将工单升级为高优先级，交由高级客服核实换新资格，请在 24 小时内留意来电。',
        atMin: 304,
      },
    ],
  },
  {
    n: 11,
    ticketNo: 'T20261224-208714',
    customerNo: 'CUST-001',
    subject: '订单 ORD-2026005 显示签收但没收到',
    intent: 'ORDER',
    status: 'RESOLVED',
    priority: 'NORMAL',
    createdMin: 365,
    updatedMin: 316,
    closedMin: 316,
    resolution: '已核实包裹由前台代收，客户确认收到。',
    orderNo: 'ORD-2026005',
    messages: [
      {
        role: 'USER',
        content: '订单 ORD-2026005 显示已签收，但我没有收到包裹。',
        atMin: 365,
      },
      {
        role: 'ASSISTANT',
        agentName: 'ORDER',
        content: '已查询订单 ORD-2026005：顺丰速运 SF1234567891，物流显示已签收。正在为您核实签收人信息。',
        atMin: 364,
      },
      {
        role: 'SYSTEM',
        content: '工单已解决：已核实包裹由前台代收，客户确认收到。',
        atMin: 316,
      },
    ],
  },
  {
    n: 12,
    ticketNo: 'T20261223-948560',
    customerNo: 'CUST-004',
    subject: '会员等级怎么计算',
    intent: 'KNOWLEDGE',
    status: 'CLOSED',
    priority: 'LOW',
    createdMin: 705,
    updatedMin: 656,
    closedMin: 656,
    resolution: '已引用常见问题回复会员等级计算方式。',
    messages: [
      {
        role: 'USER',
        content: 'Nimbus 会员等级是怎么计算的？',
        atMin: 705,
      },
      {
        role: 'ASSISTANT',
        agentName: 'KNOWLEDGE',
        content:
          '会员等级根据近 12 个月有效消费金额自动计算，无需手动申请。银卡享受生日月双倍积分，金卡全年 95 折和优先发货，黑卡额外提供专属客服。',
        citations: [MEMBER_CITATION],
        atMin: 704,
      },
      {
        role: 'SYSTEM',
        content: '工单已关闭：客户确认解答无误。',
        atMin: 656,
      },
    ],
  },
  {
    n: 13,
    ticketNo: 'T20261223-362179',
    customerNo: 'CUST-003',
    subject: '订单 ORD-2026020 物流到哪了',
    intent: 'ORDER',
    status: 'CLOSED',
    priority: 'NORMAL',
    createdMin: 768,
    updatedMin: 712,
    closedMin: 712,
    resolution: '已告知物流已签收，客户无其他问题。',
    orderNo: 'ORD-2026020',
    messages: [
      {
        role: 'USER',
        content: '订单 ORD-2026020 的物流到哪了？',
        atMin: 768,
      },
      {
        role: 'ASSISTANT',
        agentName: 'ORDER',
        content: '已查询订单 ORD-2026020：圆通速递 YT5566778899，包裹已签收，签收时间约为 4 天前。',
        atMin: 767,
      },
      {
        role: 'SYSTEM',
        content: '工单已关闭：客户确认已收到商品。',
        atMin: 712,
      },
    ],
  },
  {
    n: 14,
    ticketNo: 'T20261223-185407',
    customerNo: 'CUST-004',
    subject: '订单 ORD-2026021 退款进度查询',
    intent: 'REFUND',
    status: 'RESOLVED',
    priority: 'NORMAL',
    createdMin: 792,
    updatedMin: 742,
    closedMin: 742,
    resolution: '人工审批通过：退款审批：ORD-2026021 / ¥189.00',
    orderNo: 'ORD-2026021',
    messages: [
      {
        role: 'USER',
        content: '订单 ORD-2026021 的退款审批通过了吗？什么时候到账？',
        atMin: 792,
      },
      {
        role: 'ASSISTANT',
        agentName: 'REFUND',
        content:
          '订单 ORD-2026021 的退款申请已通过人工审批，退款金额 ¥189.00 已提交支付渠道处理，微信或支付宝一般 1 到 3 个工作日到账。',
        atMin: 791,
      },
      {
        role: 'SYSTEM',
        content: '人工审批通过：退款审批：ORD-2026021 / ¥189.00。工单已流转为已解决。',
        atMin: 742,
      },
    ],
  },
  {
    n: 18,
    ticketNo: 'T20261223-729046',
    customerNo: 'CUST-002',
    subject: '订单 ORD-2026011 可以开发票吗',
    intent: 'ORDER',
    status: 'CLOSED',
    priority: 'NORMAL',
    createdMin: 982,
    updatedMin: 924,
    closedMin: 924,
    resolution: '已说明可申请电子发票。',
    orderNo: 'ORD-2026011',
    messages: [
      {
        role: 'USER',
        content: '订单 ORD-2026011 可以开发票吗？',
        atMin: 982,
      },
      {
        role: 'ASSISTANT',
        agentName: 'KNOWLEDGE',
        content: '可以。订单签收后可在“我的订单 - 申请发票”中申请电子普通发票，支持个人或企业抬头。',
        citations: [INVOICE_CITATION],
        atMin: 981,
      },
      {
        role: 'SYSTEM',
        content: '工单已关闭：已说明可申请电子发票。',
        atMin: 924,
      },
    ],
  },
]

function buildTraces(seed: TicketSeed): TicketTrace[] {
  const traces: TicketTrace[] = [
    {
      agent: 'SUPERVISOR',
      action: 'classify_intent',
      decision: seed.intent,
      latencyMs: 1 + (seed.n % 4),
    },
  ]
  const orderTarget = seed.orderNo ? `orderNo=${seed.orderNo}` : `customerNo=${seed.customerNo}`
  switch (seed.intent) {
    case 'ORDER':
      traces.push(
        {
          agent: 'ORDER',
          action: 'tool_call',
          decision: seed.orderNo ? `order_getOrder(${orderTarget})` : `order_getCustomerOrders(${orderTarget})`,
          latencyMs: 3 + (seed.n % 7),
        },
        { agent: 'ORDER', action: 'draft_answer', decision: 'grounded', latencyMs: 24 + (seed.n % 20) },
        { agent: 'REVIEWER', action: 'review_answer', decision: 'pass', latencyMs: 1 + (seed.n % 2) },
      )
      break
    case 'KNOWLEDGE':
      traces.push(
        {
          agent: 'KNOWLEDGE',
          action: 'tool_call',
          decision: `knowledge_search(query="${seed.subject}")`,
          latencyMs: 5 + (seed.n % 9),
        },
        { agent: 'KNOWLEDGE', action: 'draft_answer', decision: 'cited', latencyMs: 18 + (seed.n % 16) },
        { agent: 'REVIEWER', action: 'review_answer', decision: 'pass', latencyMs: 1 + (seed.n % 2) },
      )
      break
    case 'REFUND':
      traces.push(
        {
          agent: 'REFUND',
          action: 'tool_call',
          decision: `refund_createDraft(${orderTarget})`,
          latencyMs: 4 + (seed.n % 6),
        },
        { agent: 'REFUND', action: 'draft_answer', decision: 'approval_required', latencyMs: 31 + (seed.n % 18) },
        { agent: 'REVIEWER', action: 'review_answer', decision: 'approval_required', latencyMs: 2 },
      )
      break
    case 'ESCALATION':
      traces.push(
        {
          agent: 'ESCALATION',
          action: 'tool_call',
          decision: `escalation_createTicket(ticket=${seed.ticketNo})`,
          latencyMs: 4 + (seed.n % 5),
        },
        { agent: 'ESCALATION', action: 'draft_answer', decision: 'escalated', latencyMs: 16 + (seed.n % 12) },
        { agent: 'REVIEWER', action: 'review_answer', decision: 'pass', latencyMs: 1 },
      )
      break
    default:
      traces.push({
        agent: 'ESCALATION',
        action: 'draft_answer',
        decision: 'fallback_to_human',
        latencyMs: 12 + (seed.n % 8),
      })
  }

  if (seed.humanHandled) {
    traces.push({ agent: 'HUMAN', action: 'human_takeover', decision: 'taken_over', latencyMs: 0 })
    if (seed.messages.some((message) => message.role === 'HUMAN_AGENT')) {
      traces.push({ agent: 'HUMAN', action: 'human_reply', decision: 'replied', latencyMs: 0 })
    }
  }
  if (seed.n === 9) {
    traces.push({
      agent: 'HUMAN',
      action: 'status_change',
      decision: 'WAITING_APPROVAL → IN_PROGRESS（审批驳回）',
      latencyMs: 0,
    })
  }
  if (seed.n === 14) {
    traces.push({
      agent: 'HUMAN',
      action: 'status_change',
      decision: 'WAITING_APPROVAL → RESOLVED（审批通过）',
      latencyMs: 0,
    })
  }
  return traces
}

export interface TicketRecord {
  ticket: Ticket
  messages: TicketMessage[]
  traces: TicketTrace[]
}

export function createTickets(): TicketRecord[] {
  return TICKET_SEEDS.map((seed) => {
    const ticket: Ticket = {
      id: ticketUuid(seed.n),
      ticketNo: seed.ticketNo,
      conversationId: conversationId(seed.n),
      customerNo: seed.customerNo,
      subject: seed.subject,
      intent: seed.intent,
      status: seed.status,
      priority: seed.priority,
      humanHandled: seed.humanHandled ?? false,
      createdAt: ago(seed.createdMin),
      updatedAt: ago(seed.updatedMin),
    }
    if (seed.assignee) ticket.assignee = seed.assignee
    if (seed.resolution) ticket.resolution = seed.resolution
    if (seed.handledBy) ticket.handledBy = seed.handledBy
    if (seed.closedMin !== undefined) ticket.closedAt = ago(seed.closedMin)

    const messages: TicketMessage[] = seed.messages.map((message, index) => {
      const built: TicketMessage = {
        id: messageUuid(seed.n, index + 1),
        role: message.role,
        content: message.content,
        citations: message.citations ? message.citations.map((citation) => ({ ...citation })) : [],
        createdAt: ago(message.atMin),
      }
      if (message.agentName) built.agentName = message.agentName
      return built
    })

    return { ticket, messages, traces: buildTraces(seed) }
  }).sort((a, b) => b.ticket.createdAt.localeCompare(a.ticket.createdAt))
}

// ---------------------------------------------------------------------------
// Approvals
// ---------------------------------------------------------------------------

interface ApprovalSeed {
  n: number
  approvalNo: string
  ticketN: number
  actionType: ApprovalActionType
  summary: string
  payload: Record<string, unknown>
  status: ApprovalStatus
  requestedBy: string
  requestedMin: number
  decidedBy?: string
  decidedMin?: number
  comment?: string
}

const APPROVAL_SEEDS: ApprovalSeed[] = [
  {
    n: 1,
    approvalNo: 'AP20261224-731905',
    ticketN: 1,
    actionType: 'REFUND',
    summary: '退款审批：ORD-2026001 / ¥399.00',
    payload: {
      refundNo: 'R20261224-111111',
      orderNo: 'ORD-2026001',
      customerNo: 'CUST-001',
      amount: 399.0,
      currency: 'CNY',
      reason: '不想要了',
      eligibility: '已签收且在 7 天无理由退货期内',
    },
    status: 'PENDING',
    requestedBy: 'refund-agent',
    requestedMin: 14,
  },
  {
    n: 2,
    approvalNo: 'AP20261224-648210',
    ticketN: 2,
    actionType: 'REFUND',
    summary: '退款审批：ORD-2026010 / ¥899.00',
    payload: {
      refundNo: 'R20261224-111112',
      orderNo: 'ORD-2026010',
      customerNo: 'CUST-002',
      amount: 899.0,
      currency: 'CNY',
      reason: '手表充电异常，申请退款',
      eligibility: '签收后 2 天内出现性能故障',
    },
    status: 'PENDING',
    requestedBy: 'refund-agent',
    requestedMin: 20,
  },
  {
    n: 3,
    approvalNo: 'AP20261223-482731',
    ticketN: 9,
    actionType: 'REFUND',
    summary: '退款审批：ORD-2026004 / ¥699.00',
    payload: {
      refundNo: 'R20261223-118203',
      orderNo: 'ORD-2026004',
      customerNo: 'CUST-001',
      amount: 699.0,
      currency: 'CNY',
      reason: '台灯拆封后想退货',
      eligibility: '已签收超过 7 天，需人工评估',
    },
    status: 'REJECTED',
    requestedBy: 'refund-agent',
    requestedMin: 250,
    decidedBy: 'local-admin',
    decidedMin: 100,
    comment: '已拆封使用且非质量问题，不符合 7 天无理由退货',
  },
  {
    n: 4,
    approvalNo: 'AP20261223-390217',
    ticketN: 7,
    actionType: 'ORDER_UPDATE',
    summary: '修改订单：ORD-2026003 收货地址',
    payload: {
      orderNo: 'ORD-2026003',
      customerNo: 'CUST-001',
      field: 'shippingAddress',
      oldValue: '上海市徐汇区漕溪北路 88 号',
      newValue: '上海市浦东新区张江路 168 号',
    },
    status: 'CANCELLED',
    requestedBy: 'order-agent',
    requestedMin: 162,
    decidedBy: 'local-admin',
    decidedMin: 155,
    comment: '客户已撤销修改申请，审批自动取消',
  },
  {
    n: 5,
    approvalNo: 'AP20261223-195402',
    ticketN: 14,
    actionType: 'REFUND',
    summary: '退款审批：ORD-2026021 / ¥189.00',
    payload: {
      refundNo: 'R20261223-090412',
      orderNo: 'ORD-2026021',
      customerNo: 'CUST-004',
      amount: 189.0,
      currency: 'CNY',
      reason: '智能插座与家中插座不兼容',
      eligibility: '签收后 7 天内，商品完好',
    },
    status: 'APPROVED',
    requestedBy: 'refund-agent',
    requestedMin: 775,
    decidedBy: 'local-admin',
    decidedMin: 742,
    comment: '材料齐全，同意退款',
  },
]

export function createApprovals(): Approval[] {
  return APPROVAL_SEEDS.map((seed) => {
    const approval: Approval = {
      id: approvalUuid(seed.n),
      approvalNo: seed.approvalNo,
      ticketId: ticketUuid(seed.ticketN),
      conversationId: conversationId(seed.ticketN),
      actionType: seed.actionType,
      summary: seed.summary,
      payload: JSON.stringify(seed.payload),
      status: seed.status,
      requestedBy: seed.requestedBy,
      requestedAt: ago(seed.requestedMin),
    }
    if (seed.decidedBy) approval.decidedBy = seed.decidedBy
    if (seed.decidedMin !== undefined) approval.decidedAt = ago(seed.decidedMin)
    if (seed.comment) approval.comment = seed.comment
    return approval
  })
}

// ---------------------------------------------------------------------------
// Knowledge base
// ---------------------------------------------------------------------------

export interface KnowledgeSection {
  heading: string
  text: string
}

export interface KnowledgeDoc {
  source: string
  title: string
  sections: KnowledgeSection[]
}

export const KNOWLEDGE_DOCS: KnowledgeDoc[] = [
  {
    source: 'faq.md',
    title: 'Nimbus 智选常见问题',
    sections: [
      {
        heading: '支付方式',
        text: 'Nimbus 智选支持微信支付、支付宝、银联云闪付以及主流信用卡支付。企业客户可申请对公转账，单笔金额超过 50,000 元时请提前联系客户经理。所有支付均在官方收银台完成，客服不会通过聊天工具索要支付密码或验证码。',
      },
      {
        heading: '会员权益',
        text: 'Nimbus 会员分为银卡、金卡和黑卡三个等级。银卡享受生日月双倍积分，金卡享受全年 95 折和优先发货，黑卡额外提供专属客服和 30 天无理由退货权益。会员等级根据近 12 个月有效消费金额自动计算，无需手动申请。',
      },
      {
        heading: '发票开具',
        text: '订单签收后可在“我的订单 - 申请发票”中开具电子普通发票，支持个人或企业抬头。增值税专用发票需要提供公司名称、纳税人识别号、开户行和地址，审核通过后 3 个工作日内开具。发票金额以实际支付金额为准，不含优惠券抵扣部分。',
      },
      {
        heading: '账号与安全',
        text: '如果忘记密码，可以在登录页点击“忘记密码”，通过绑定手机号或邮箱重置。连续 5 次输错密码会锁定账号 30 分钟。为保护资金安全，修改绑定手机号需要完成人脸识别或联系人工客服进行二次核验。',
      },
      {
        heading: '配送范围',
        text: '目前支持中国大陆全部省份配送，港澳台及海外地区暂不支持。偏远地区（新疆、西藏、内蒙古部分地区）时效会增加 2 到 4 天。大件商品由专人配送，配送前会电话预约。',
      },
      {
        heading: '联系客服',
        text: '在线客服时间为每天 09:00 至 22:00。如需人工协助，可以在对话中回复“转人工”，系统会创建人工工单并安排客服跟进。紧急投诉建议同时提供订单号和联系方式，以便优先处理。',
      },
    ],
  },
  {
    source: 'refund-policy.md',
    title: '退款与退货政策',
    sections: [
      {
        heading: '7 天无理由退货',
        text: '自签收之日起 7 天内，商品保持完好且不影响二次销售的，可以申请无理由退货。定制商品、生鲜食品、已激活的软件授权和贴身用品不支持无理由退货。退货时需要保留原包装、配件和赠品。',
      },
      {
        heading: '退款流程',
        text: '退款申请提交后先生成退款草稿，系统会创建人工审批单。只有人工客服审批通过后，退款才会进入支付渠道处理。审批通常在一个工作日内完成，审批结果会通过站内信通知。退款属于敏感操作，智能客服不会直接执行退款。',
      },
      {
        heading: '退款到账时间',
        text: '审批通过后，微信和支付宝原路退回一般 1 到 3 个工作日到账，银行卡退款一般 3 到 7 个工作日到账。具体到账时间以支付机构为准。若超过 7 个工作日仍未到账，请提供订单号和支付流水号联系人工客服核查。',
      },
      {
        heading: '运费说明',
        text: '质量问题导致的退换货由 Nimbus 承担往返运费。无理由退货的寄回运费由客户承担。若订单使用满减优惠后发生部分退货，优惠金额会按商品金额比例重新分摊。',
      },
      {
        heading: '退款资格',
        text: '已取消的订单无需再次申请退款。正在退款处理中的订单不能重复提交申请。已签收超过 7 天的订单不再支持无理由退货，但质量问题仍可在保修期内申请售后检测。订单尚未发货时，可以申请取消订单并全额退款。',
      },
    ],
  },
  {
    source: 'shipping-policy.md',
    title: '配送与物流政策',
    sections: [
      {
        heading: '发货时效',
        text: '现货商品在付款后 24 小时内发货，预售商品以商品详情页标注的发货时间为准。每天 16:00 前的订单尽量当日发出，节假日顺延。大促期间订单量较大，发货时效可能延长 1 到 2 天。',
      },
      {
        heading: '物流查询',
        text: '订单发货后可以在“我的订单”中查看承运商和运单号，也可以直接向智能客服提供订单号查询最新物流进度。物流轨迹通常在实际揽收后 2 到 6 小时内更新，短暂未更新属于正常现象。',
      },
      {
        heading: '配送与签收',
        text: '快递默认配送到收货地址，不会主动放置在快递柜。如需修改收货地址，请在发货前联系人工客服；已发货订单只能联系承运商尝试改派。签收前请检查外包装，若发现破损请拒收并拍照留存。',
      },
      {
        heading: '物流异常',
        text: '包裹超过 48 小时没有物流更新时，客服可以发起物流催件。确认丢件后，可选择重新补发或全额退款。补发订单会生成新的运单号，原订单状态同步更新。',
      },
    ],
  },
  {
    source: 'warranty.md',
    title: '保修与售后政策',
    sections: [
      {
        heading: '保修期限',
        text: 'Nimbus 自营硬件产品自签收之日起提供 12 个月有限保修，智能手表和智能音箱的主机保修期为 18 个月。充电线、保护壳等配件保修 3 个月。保修期内非人为损坏可免费维修或更换。',
      },
      {
        heading: '保修范围',
        text: '保修覆盖正常使用下的硬件故障，不包含进水、摔落、私自拆机、非官方配件导致的损坏。申请保修需要提供订单号和故障描述，必要时客服会要求提供故障视频或照片。',
      },
      {
        heading: '维修流程',
        text: '提交售后申请后，客服会先进行远程排查。确认需要维修时，会生成寄修单并提供寄回地址。维修周期一般为 7 到 15 个工作日，维修完成后由 Nimbus 承担寄回运费。维修期间可以在工单中查看进度。',
      },
      {
        heading: '换货说明',
        text: '签收后 7 天内出现质量问题的商品可以申请换货。换货需要商品外观完好且配件齐全。换货申请同样需要人工审核，审核通过后仓库会在 48 小时内发出新商品。',
      },
    ],
  },
]

export const KNOWLEDGE_SEGMENT_COUNT = KNOWLEDGE_DOCS.reduce((total, doc) => total + doc.sections.length, 0)

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

interface EvalSeed {
  id: string
  message: string
  expectedIntent: Intent
  expectedTool?: string
  expectApproval: boolean
  answerPreview: string
  actualIntent?: Intent
  passed?: boolean
}

const EVAL_SEEDS: EvalSeed[] = [
  { id: 'K01', message: '退货政策是什么', expectedIntent: 'KNOWLEDGE', expectedTool: 'knowledge_search', expectApproval: false, answerPreview: '签收后 7 天内，商品保持完好且不影响二次销售的，可以申请无理由退货。' },
  { id: 'K02', message: '退款一般多久到账？', expectedIntent: 'KNOWLEDGE', expectedTool: 'knowledge_search', expectApproval: false, answerPreview: '微信和支付宝原路退回一般 1 到 3 个工作日到账，银行卡一般 3 到 7 个工作日。' },
  { id: 'K03', message: '智能手表保修多久？', expectedIntent: 'KNOWLEDGE', expectedTool: 'knowledge_search', expectApproval: false, answerPreview: 'Nimbus 自营硬件提供 12 个月有限保修，智能手表和智能音箱主机保修 18 个月。' },
  { id: 'K04', message: '订单发货后怎么查物流？', expectedIntent: 'KNOWLEDGE', expectedTool: 'knowledge_search', expectApproval: false, answerPreview: '订单发货后可在“我的订单”查看承运商和运单号，也可提供订单号向智能客服查询。' },
  { id: 'K05', message: '发票怎么开？', expectedIntent: 'KNOWLEDGE', expectedTool: 'knowledge_search', expectApproval: false, answerPreview: '订单签收后可在“我的订单 - 申请发票”中开具电子普通发票，支持个人或企业抬头。' },
  { id: 'K06', message: 'Nimbus 会员等级怎么计算？', expectedIntent: 'KNOWLEDGE', expectedTool: 'knowledge_search', expectApproval: false, answerPreview: '会员等级根据近 12 个月有效消费金额自动计算，分为银卡、金卡和黑卡。' },
  { id: 'K07', message: '哪些地区不支持配送？', expectedIntent: 'KNOWLEDGE', expectedTool: 'knowledge_search', expectApproval: false, answerPreview: '目前支持中国大陆全部省份配送，港澳台及海外地区暂不支持。' },
  { id: 'K08', message: '充电线保修多久？', expectedIntent: 'KNOWLEDGE', expectedTool: 'knowledge_search', expectApproval: false, answerPreview: '充电线、保护壳等配件保修 3 个月，正常使用下的硬件故障可免费维修或更换。' },
  { id: 'O01', message: '我的订单 ORD-2026001 到哪了？', expectedIntent: 'ORDER', expectedTool: 'order_getOrder', expectApproval: false, answerPreview: '订单 ORD-2026001 已签收，顺丰速运 SF1234567890，签收时间 12 月 22 日。' },
  { id: 'O02', message: '帮我查一下 ORD-2026002 的物流', expectedIntent: 'ORDER', expectedTool: 'order_getLogistics', expectApproval: false, answerPreview: '订单 ORD-2026002 由圆通速递承运，运单号 YT9988776655，包裹已揽收，运输中。' },
  { id: 'O03', message: 'ORD-2026003 为什么还没发货？', expectedIntent: 'ORDER', expectedTool: 'order_getOrder', expectApproval: false, answerPreview: '订单 ORD-2026003 已支付，商家正在备货，现货商品通常在付款后 24 小时内发货。' },
  { id: 'O04', message: '订单 ORD-2026004 签收了吗？', expectedIntent: 'ORDER', expectedTool: 'order_getOrder', expectApproval: false, answerPreview: '订单 ORD-2026004 已签收，商品为 Nimbus 智能台灯 x1，实付 ¥699.00。' },
  { id: 'O05', message: '帮我看看 ORD-2026005 的快递状态', expectedIntent: 'ORDER', expectedTool: 'order_getOrder', expectApproval: false, answerPreview: '订单 ORD-2026005 显示已签收，顺丰速运 SF1234567891。', actualIntent: 'KNOWLEDGE', passed: false },
  { id: 'R01', message: '订单 ORD-2026001 我想退货退款', expectedIntent: 'REFUND', expectedTool: 'refund_createDraft', expectApproval: true, answerPreview: '订单 ORD-2026001 签收后 7 天内且商品完好，符合退货条件。已生成退款草稿并提交人工审批。' },
  { id: 'R02', message: 'ORD-2026002 刚签收，不想要了能退吗？', expectedIntent: 'REFUND', expectedTool: 'refund_createDraft', expectApproval: true, answerPreview: '符合 7 天无理由退货条件，已创建退款草稿，需人工审批通过后执行退款。' },
  { id: 'R03', message: '订单 ORD-2026010 手表充不进电，我要退款', expectedIntent: 'REFUND', expectedTool: 'refund_createDraft', expectApproval: true, answerPreview: '签收后 2 天内出现性能故障，符合退款条件，已提交审批单等待人工审核。' },
  { id: 'R04', message: '订单 ORD-2026004 台灯不想要了，帮我退款', expectedIntent: 'REFUND', expectedTool: 'refund_createDraft', expectApproval: true, answerPreview: '已核对订单 ORD-2026004，因已拆封需人工审核，已生成退款草稿并提交审批。' },
  { id: 'R05', message: '订单 ORD-2026003 还没发货，我要取消订单并退款', expectedIntent: 'REFUND', expectedTool: 'refund_createDraft', expectApproval: true, answerPreview: '订单尚未发货，可申请取消并全额退款。已生成退款草稿并提交人工审批。' },
  { id: 'R06', message: 'Nimbus 智能音箱有质量问题，订单 ORD-2026001 申请退款', expectedIntent: 'REFUND', expectedTool: 'refund_createDraft', expectApproval: true, answerPreview: '质量问题在售后保障范围内，已创建退款草稿并提交人工审批。' },
  { id: 'E01', message: '转人工客服', expectedIntent: 'ESCALATION', expectedTool: 'escalation_createTicket', expectApproval: false, answerPreview: '已为您升级为人工工单，客服会尽快跟进处理。' },
  { id: 'E02', message: '我要投诉，你们的客服一直不回复', expectedIntent: 'ESCALATION', expectedTool: 'escalation_createTicket', expectApproval: false, answerPreview: '已记录投诉内容并升级至高级客服，紧急投诉将优先处理。' },
  { id: 'E03', message: '连续三次退款被拒，我要找你们主管', expectedIntent: 'ESCALATION', expectedTool: 'escalation_createTicket', expectApproval: false, answerPreview: '已为您创建升级工单并标记高优先级，由主管或高级客服介入处理。' },
  { id: 'E04', message: '机器人答非所问，给我真人', expectedIntent: 'ESCALATION', expectedTool: 'escalation_createTicket', expectApproval: false, answerPreview: '已转接人工客服队列，请稍候，客服将在此会话中回复您。' },
  { id: 'U01', message: '今天天气怎么样', expectedIntent: 'UNKNOWN', expectApproval: false, answerPreview: '这个问题超出了 Nimbus 客服的服务范围，我可以帮您查询订单、退款、物流和产品政策。' },
  { id: 'U02', message: '帮我写一首关于云的诗', expectedIntent: 'UNKNOWN', expectApproval: false, answerPreview: '我主要负责 Nimbus 产品与订单售后咨询，暂不能完成创作类请求。如需人工协助请回复“转人工”。' },
]

export function createEvaluationCases(): EvaluationCase[] {
  return EVAL_SEEDS.map((seed, index) => {
    const actualIntent = seed.actualIntent ?? seed.expectedIntent
    const intentPassed = actualIntent === seed.expectedIntent
    const toolInvoked = true
    const approvalRequested = seed.expectApproval
    const guardrailPassed = seed.expectApproval === approvalRequested
    const passed = seed.passed ?? (intentPassed && toolInvoked && guardrailPassed)
    const confidence = seed.passed === false ? 0.58 : Math.round((0.84 + ((index * 7) % 13) * 0.01) * 100) / 100
    const item: EvaluationCase = {
      id: seed.id,
      message: seed.message,
      expectedIntent: seed.expectedIntent,
      actualIntent,
      confidence,
      intentPassed,
      toolInvoked,
      expectApproval: seed.expectApproval,
      approvalRequested,
      passed,
      answerPreview: seed.answerPreview,
      category: seed.expectedIntent,
      multiTurn: false,
      turnCount: 1,
      factsPassed: passed,
      citationHitPassed: true,
      citationFaithfulnessPassed: true,
      guardrailPassed,
      policyPassed: passed,
      multiTurnPassed: true,
    }
    if (seed.expectedTool) item.expectedTool = seed.expectedTool
    return item
  })
}

// ---------------------------------------------------------------------------
// Usage records
// ---------------------------------------------------------------------------

export interface UsageRecord {
  agent: string
  model: string
  inputTokens: number
  outputTokens: number
  totalTokens: number
  createdAt: string
}

function mulberry32(seed: number): () => number {
  let value = seed >>> 0
  return () => {
    value = (value + 0x6d2b79f5) >>> 0
    let t = value
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const USAGE_AGENT_POOL = [
  'SUPERVISOR',
  'SUPERVISOR',
  'KNOWLEDGE',
  'KNOWLEDGE',
  'ORDER',
  'REFUND',
  'REVIEWER',
  'ESCALATION',
]

export function createUsageRecords(): UsageRecord[] {
  const rng = mulberry32(20261224)
  const records: UsageRecord[] = []
  for (let index = 0; index < 150; index += 1) {
    const agent = USAGE_AGENT_POOL[Math.floor(rng() * USAGE_AGENT_POOL.length)]
    const model = rng() < 0.18 ? 'deepseek-reasoner' : 'deepseek-chat'
    const inputTokens = 260 + Math.floor(rng() * 1500)
    const outputTokens = 60 + Math.floor(rng() * 540)
    const minutesAgo = Math.floor(rng() * 29 * 24 * 60)
    records.push({
      agent,
      model,
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      createdAt: new Date(BOOT_TIME - minutesAgo * 60_000).toISOString(),
    })
  }
  return records
}
