# Nimbus 调度台 · 智能客服管理后台

基于 Vue 3 + Vite + TypeScript 的 Nimbus 智能客服 / 工单系统管理后台，覆盖客服坐席与管理员在浏览器端需要的工单、审批、会话、订单、知识、评估与用量管理能力。

> 客户侧的对话入口（`POST /api/v1/chat`、`POST /api/v1/chat/stream`）不包含在管理后台中。

## 页面与能力

| 页面 | 路由 | 对应接口 |
|---|---|---|
| 连接工作台 | `/login` | 本地保存 API Key，不调用接口；支持客服 / 管理员演示身份与自定义 Key |
| 调度总览 | `/` | 工单统计、最近工单、待审批队列、近 7 天用量汇总 |
| 工单中心 | `/tickets` | `GET /tickets`、`GET /tickets/stats`、`POST /tickets`（新建工单） |
| 工单详情 | `/tickets/:ticketNo` | `GET /tickets/{ticketNo}`、`PATCH /tickets/{ticketNo}/status`、`POST /tickets/{ticketNo}/takeover`、`POST /tickets/{ticketNo}/messages`、`POST /tickets/{ticketNo}/release`、`GET /tickets/{ticketNo}/traces` |
| 审批中心 | `/approvals` | `GET /approvals`、`GET /approvals/{approvalNo}`、`POST /approvals/{approvalNo}/decision`（仅管理员） |
| 会话档案 | `/conversations` | `GET /chat/{conversationId}/messages`、`DELETE /chat/{conversationId}/memory`（仅查看历史与清理短期记忆，无对话入口） |
| 订单查询 | `/orders` | `GET /customers/{customerNo}/orders`、`GET /orders/{orderNo}?customerNo=`、`GET /orders/{orderNo}/logistics?customerNo=` |
| 知识库 | `/knowledge` | `POST /knowledge/search`、`POST /knowledge/reindex`（仅管理员） |
| 评估中心 | `/evaluation` | `POST /evaluation/run`（仅管理员） |
| 用量与成本 | `/usage` | `GET /usage/summary?from=&to=` |

交互要点：

- 全局凭证保存在浏览器 `localStorage`，所有请求使用 `X-API-Key` 请求头；接口返回 `401 / 40100` 时自动清除凭证并回到连接页。
- 工单列表按接口口径实现：选择状态时清除客户号筛选，按客户号查询时回到全部状态；两类筛选不会同时发送。
- 后端 `non_null` 配置会省略空字段，所有可选字段在页面中均有兜底展示。
- 审批单 `payload` 按 JSON 字符串解析后以键值对展示，并可展开查看原始 JSON。
- 审批决策、重建索引、运行评估对客服坐席禁用并给出提示；使用自定义 Key 时由后端角色决定是否允许。
- 错误响应（401、403、404、409、40001 等）会展示后端 `message`，不会静默失败。
- 时间按浏览器本地时区展示；用量接口的时间范围在请求时转换为 UTC ISO-8601。

## 技术栈

- Vue 3（`<script setup>`）+ Vue Router 4 + TypeScript
- Vite 8
- 原生 CSS 设计系统（无 UI 组件库），Manrope / JetBrains Mono 通过 `@fontsource-variable` 本地打包
- `@lucide/vue` 图标
- 开发环境内置 Vite Mock 中间件（`mock/`），不进入生产构建

## 快速开始

要求 Node.js 20.19+（推荐 22+）。

```bash
npm install
npm run dev
```

打开 <http://localhost:5173>。

开发环境默认启用内置 Mock API（`.env.development` 中 `VITE_USE_MOCK=true`），无需启动 Java 后端即可体验全部页面与操作。Mock 数据保存在 Vite 服务进程内存中，重启开发服务器后重置。

### 演示身份

| 身份 | 演示 API Key | 说明 |
|---|---|---|
| 客服坐席 `AGENT` | `demo-agent-key` | 工单全流程、人工接管 / 回复、审批只读、知识检索、用量查询 |
| 管理员 `ADMIN` | `demo-admin-key` | 包含客服能力，并可审批决策、重建向量索引、运行评估 |
| 自定义凭证 `CUSTOM` | 自行填写 | 实际权限由后端决定；Mock 环境仅接受 `demo-*` 演示 Key（另含 `demo-service-key`、`demo-customer-key`） |

### 连接真实后端

1. 启动 `customer-support-agent` 后端（默认 `http://localhost:8080`）。
2. 修改 `.env.development`：

```dotenv
VITE_USE_MOCK=false
VITE_PROXY_TARGET=http://localhost:8080
```

3. 重新执行 `npm run dev`。开发服务器会将 `/api` 代理到后端；后端 `WebConfig` 也允许 `http://localhost:3000` 与 `http://localhost:5173` 跨域访问。
4. 在后端 `local` profile 下，演示身份 Key 与 Mock 环境一致（`demo-agent-key` / `demo-admin-key`）。生产环境请在连接页选择“自定义凭证”并填写后端实际配置的 Key。

### 生产构建

```bash
npm run build
npm run preview
```

生产环境固定使用真实 API。`.env.production` 中 `VITE_API_BASE_URL=/api/v1` 适合与后端同源部署或由网关反向代理 `/api/v1`；如前后端分离部署，请在构建前改成完整地址。

## 环境变量

| 变量 | 说明 | 默认值 |
|---|---|---|
| `VITE_API_BASE_URL` | API 基础路径 | `/api/v1` |
| `VITE_USE_MOCK` | 仅开发环境生效；`true` 时启用内置 Mock API | 开发 `true`，生产 `false` |
| `VITE_PROXY_TARGET` | 关闭 Mock 时的开发代理目标 | `http://localhost:8080` |

## 脚本

| 命令 | 说明 |
|---|---|
| `npm run dev` | 启动开发服务器（端口 5173） |
| `npm run build` | 类型检查并构建生产产物到 `dist/` |
| `npm run preview` | 预览生产构建（端口 4173） |
| `npm run typecheck` | 仅运行 `vue-tsc` 类型检查 |
| `npm run mock:check` | 运行 Mock API 冒烟断言（鉴权、分页、状态机、接管/回复/释放、审批、会话、订单、知识、评估、用量） |

## 目录结构

```text
.
├── mock/
│   ├── data.ts          # 演示数据：18 张工单、11 笔订单、5 条审批、知识文档、评估用例、用量记录
│   ├── server.ts        # /api/v1 Mock 路由与业务规则（与 API 文档口径一致）
│   ├── plugin.ts        # Vite 开发中间件插件
│   └── smoke.ts         # Mock API 冒烟测试
├── src/
│   ├── components/      # AppShell、对话框、消息线程、Token 分组条形图 / 表格、新建工单等
│   ├── lib/             # API 客户端、格式化与枚举映射、会话状态、Toast
│   ├── router/          # 路由与登录守卫
│   ├── styles/          # 设计令牌与全局样式
│   ├── types/           # API 类型定义
│   └── views/           # 9 个页面视图
├── .env.development
├── .env.production
├── .env.example
└── vite.config.ts
```

## 与真实后端对接时的注意事项

- `GET /tickets` 在传入 `status` 时会忽略 `customerNo`；页面已通过交互避免同时提交两个条件。
- `GET /orders/{orderNo}` 与 `/logistics` 必须携带 `customerNo` 查询参数；订单不存在或不属于该客户时统一返回 `40400`。
- 审批列表和详情对客服开放，`POST /approvals/{approvalNo}/decision` 仅 `ADMIN` 可调用，且 `decidedBy` 必须由请求显式提交；页面默认填入当前身份名，可手动修改。
- `POST /knowledge/reindex` 需要在后端启用向量能力（`AI_ENABLED=true` 且配置向量存储，如 `RAG_VECTOR_STORE=pgvector`）。未启用时后端返回 `409 / 40900`，页面会展示错误与配置提示。
- `POST /evaluation/run` 同步执行 25 条固定用例，耗时可能较长；页面在运行期间展示已用时间并禁止重复提交，结果保存在 `sessionStorage` 以便返回页面时查看。
- `GET /usage/summary` 的预估成本单位与后端费率配置一致，默认费率为 0 时显示 `0.000000`；确定性模式（`AI_ENABLED=false`）不会产生用量记录。
- 客户侧的 `POST /api/v1/chat` 与 `POST /api/v1/chat/stream` 未在本项目中实现页面入口。
