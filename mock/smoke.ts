import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import assert from 'node:assert/strict'
import { createMockHandler } from './server.ts'

const handler = createMockHandler()
const server = createServer((req, res) => {
  void handler(req, res)
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const { port } = server.address() as AddressInfo
const base = `http://127.0.0.1:${port}/api/v1`

interface ApiResponse {
  status: number
  body: any
}

async function call(
  method: string,
  path: string,
  key: string | null = 'demo-agent-key',
  body?: unknown,
): Promise<ApiResponse> {
  const headers: Record<string, string> = {}
  if (key) headers['X-API-Key'] = key
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  return { status: response.status, body: await response.json() }
}

const AGENT = 'demo-agent-key'
const ADMIN = 'demo-admin-key'
const CUSTOMER = 'demo-customer-key'

// Auth
assert.equal((await call('GET', '/tickets/stats', null)).status, 401)
assert.equal((await call('GET', '/tickets/stats', CUSTOMER)).status, 403)

// Stats and list
const stats = await call('GET', '/tickets/stats')
assert.equal(stats.body.data.TOTAL, 18)
assert.equal(stats.body.data.PENDING, 4)
assert.equal(stats.body.data.WAITING_APPROVAL, 2)

const pending = await call('GET', '/tickets?status=PENDING&size=2&page=0')
assert.equal(pending.body.data.total, 4)
assert.equal(pending.body.data.items.length, 2)
assert.equal(pending.body.data.totalPages, 2)
assert.ok(pending.body.data.items.every((item: any) => item.status === 'PENDING'))

// status 存在时忽略 customerNo（与文档口径一致）
const statusWins = await call('GET', '/tickets?status=PENDING&customerNo=CUST-001')
assert.equal(statusWins.body.data.total, 4)
const byCustomer = await call('GET', '/tickets?customerNo=CUST-001&size=50')
assert.ok(byCustomer.body.data.items.length > 0)
assert.ok(byCustomer.body.data.items.every((item: any) => item.customerNo === 'CUST-001'))

// Ticket detail / traces
const detail = await call('GET', '/tickets/T20261224-482913')
assert.equal(detail.body.data.ticket.status, 'WAITING_APPROVAL')
assert.ok(detail.body.data.messages.length >= 2)
assert.ok(detail.body.data.traces.length >= 3)
assert.equal(detail.body.data.approvals[0].approvalNo, 'AP20261224-731905')
const traces = await call('GET', '/tickets/T20261224-482913/traces')
assert.equal(traces.body.data.length, detail.body.data.traces.length)
assert.equal((await call('GET', '/tickets/NOPE')).status, 404)

// Create ticket + status machine
const created = await call('POST', '/tickets', AGENT, {
  customerNo: 'CUST-001',
  subject: '手动建单测试',
  description: '客户来电反馈问题',
  intent: 'ORDER',
  priority: 'HIGH',
})
assert.equal(created.body.message, 'created')
assert.equal(created.body.data.status, 'PENDING')
assert.ok(created.body.data.conversationId.startsWith('manual-'))
const newNo = created.body.data.ticketNo
const newDetail = await call('GET', `/tickets/${newNo}`)
assert.equal(newDetail.body.data.messages[0].role, 'USER')
assert.equal(newDetail.body.data.messages[0].content, '客户来电反馈问题')
const closed = await call('PATCH', `/tickets/${newNo}/status`, AGENT, {
  status: 'CLOSED',
  resolution: '测试关闭',
  assignee: 'local-agent',
})
assert.equal(closed.body.data.status, 'CLOSED')
assert.ok(closed.body.data.closedAt)
assert.equal(closed.body.data.resolution, '测试关闭')
const illegal = await call('PATCH', `/tickets/${newNo}/status`, AGENT, { status: 'IN_PROGRESS' })
assert.equal(illegal.status, 409)
assert.equal(illegal.body.code, 40900)

// Takeover / reply / release
const takeover = await call('POST', '/tickets/T20261224-274956/takeover', ADMIN)
assert.equal(takeover.body.data.status, 'IN_PROGRESS')
assert.equal(takeover.body.data.humanHandled, true)
assert.equal(takeover.body.data.handledBy, 'local-admin')
const blockedReply = await call('POST', '/tickets/T20261224-274956/messages', AGENT, { content: 'hi' })
assert.equal(blockedReply.status, 409)
const reply = await call('POST', '/tickets/T20261224-274956/messages', ADMIN, { content: '您好，已为您催单。' })
assert.equal(reply.body.data.role, 'HUMAN_AGENT')
assert.equal(reply.body.data.agentName, 'local-admin')
const release = await call('POST', '/tickets/T20261224-274956/release', ADMIN)
assert.equal(release.body.data.humanHandled, false)
assert.equal(release.body.data.assignee, undefined)
const takeoverAgain = await call('POST', '/tickets/T20261224-274956/takeover', AGENT)
assert.equal(takeoverAgain.body.data.handledBy, 'local-agent')
const blockedRelease = await call('POST', '/tickets/T20261224-274956/release', ADMIN)
assert.equal(blockedRelease.status, 409)
const endedTakeover = await call('POST', '/tickets/T20261224-136820/takeover', AGENT)
assert.equal(endedTakeover.status, 409)

// Approvals
const approvals = await call('GET', '/approvals?status=PENDING')
assert.equal(approvals.body.data.total, 2)
const approvalDetail = await call('GET', '/approvals/AP20261224-731905')
assert.equal(JSON.parse(approvalDetail.body.data.payload).orderNo, 'ORD-2026001')
const denied = await call('POST', '/approvals/AP20261224-731905/decision', AGENT, {
  approved: true,
  decidedBy: 'local-agent',
})
assert.equal(denied.status, 403)
const approved = await call('POST', '/approvals/AP20261224-731905/decision', ADMIN, {
  approved: true,
  decidedBy: '王审核',
  comment: '同意退款',
})
assert.equal(approved.body.data.status, 'APPROVED')
assert.equal(approved.body.data.decidedBy, '王审核')
const afterApproveTicket = await call('GET', '/tickets/T20261224-482913')
assert.equal(afterApproveTicket.body.data.ticket.status, 'RESOLVED')
assert.ok(afterApproveTicket.body.data.ticket.resolution.startsWith('人工审批通过'))
assert.ok(afterApproveTicket.body.data.messages.at(-1).role === 'SYSTEM')
const afterApproveOrder = await call('GET', '/orders/ORD-2026001?customerNo=CUST-001')
assert.equal(afterApproveOrder.body.data.status, 'REFUNDING')
const duplicate = await call('POST', '/approvals/AP20261224-731905/decision', ADMIN, {
  approved: false,
  decidedBy: '王审核',
})
assert.equal(duplicate.status, 409)
const rejected = await call('POST', '/approvals/AP20261224-648210/decision', ADMIN, {
  approved: false,
  decidedBy: '王审核',
  comment: '需补充故障视频',
})
assert.equal(rejected.body.data.status, 'REJECTED')
const afterRejectTicket = await call('GET', '/tickets/T20261224-517246')
assert.equal(afterRejectTicket.body.data.ticket.status, 'IN_PROGRESS')
const afterRejectOrder = await call('GET', '/orders/ORD-2026010?customerNo=CUST-002')
assert.equal(afterRejectOrder.body.data.status, 'DELIVERED')

// Conversations
const convId = '2f1c8b0e-1234-4abc-9def-000000000001'
const messagesBefore = await call('GET', `/chat/${convId}/messages`)
assert.ok(messagesBefore.body.data.length >= 2)
const cleared = await call('DELETE', `/chat/${convId}/memory`)
assert.equal(cleared.body.code, 0)
assert.equal(cleared.body.data, undefined)
const messagesAfter = await call('GET', `/chat/${convId}/messages`)
assert.equal(messagesAfter.body.data.length, messagesBefore.body.data.length)
assert.equal((await call('GET', '/chat/nope/messages')).status, 404)

// Orders
const orders = await call('GET', '/customers/CUST-001/orders')
assert.equal(orders.body.data.length, 5)
assert.ok(orders.body.data.every((order: any) => order.createdAt === undefined))
assert.equal((await call('GET', '/orders/ORD-2026001')).body.code, 40000)
assert.equal((await call('GET', '/orders/ORD-2026010?customerNo=CUST-001')).status, 404)
const logistics = await call('GET', '/orders/ORD-2026002/logistics?customerNo=CUST-001')
assert.equal(logistics.body.data.latestEvent, '包裹已揽收，运输中')
assert.equal((await call('GET', '/customers/CUST-002/orders', CUSTOMER)).status, 403)

// Knowledge
const search = await call('POST', '/knowledge/search', AGENT, { query: '签收后多久可以退货', topK: 3 })
assert.ok(search.body.data.length > 0 && search.body.data.length <= 3)
assert.equal(search.body.data[0].source, 'refund-policy.md')
assert.ok(search.body.data[0].score > 0 && search.body.data[0].score <= 1)
assert.equal((await call('POST', '/knowledge/search', AGENT, { query: '' })).status, 400)
assert.equal((await call('POST', '/knowledge/search', AGENT, { query: '发票', topK: 11 })).status, 400)
assert.equal((await call('POST', '/knowledge/reindex', AGENT)).status, 403)
const reindex = await call('POST', '/knowledge/reindex', ADMIN)
assert.equal(reindex.body.data.documents, 4)
assert.equal(reindex.body.data.segments, 19)

// Evaluation
assert.equal((await call('POST', '/evaluation/run', AGENT)).status, 403)
const evaluation = await call('POST', '/evaluation/run', ADMIN)
assert.equal(evaluation.body.data.total, 25)
assert.equal(evaluation.body.data.passRate, 0.96)
assert.equal(evaluation.body.data.intentAccuracy, 0.96)
assert.equal(evaluation.body.data.approvalGuardrailRate, 1)
assert.equal(evaluation.body.data.cases.filter((item: any) => item.passed).length, 24)
assert.equal(evaluation.body.data.answerFactAccuracy, 0.96)
assert.equal(evaluation.body.data.citationHitRate, 1)
assert.equal(evaluation.body.data.llmJudgeEnabled, false)
assert.equal(evaluation.body.data.metadata.datasetCount, 25)
assert.equal(evaluation.body.data.cases[0].category, 'KNOWLEDGE')
assert.equal(evaluation.body.data.multiTurnAccuracy, undefined)

// Usage
const usage = await call('GET', '/usage/summary')
assert.equal(usage.body.data.calls, 150)
assert.ok(usage.body.data.byAgent.length > 0)
assert.ok(usage.body.data.byModel.length > 0)
const emptyUsage = await call('GET', '/usage/summary?from=2020-01-01T00:00:00Z&to=2020-01-02T00:00:00Z')
assert.equal(emptyUsage.body.data.calls, 0)
assert.deepEqual(emptyUsage.body.data.byAgent, [])
assert.equal((await call('GET', '/usage/summary?from=not-a-date')).status, 400)
assert.equal((await call('GET', '/usage/summary', CUSTOMER)).status, 403)

server.close()
console.log('Mock API smoke checks passed: 40+ assertions across 9 modules')
