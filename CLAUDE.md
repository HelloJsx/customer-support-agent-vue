# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Vue 3 + Vite + TypeScript admin SPA for the Nimbus customer-support system. It covers the support/admin side only: login, dashboard, tickets, approvals, conversation history & memory, orders/logistics, knowledge base, evaluation, and LLM usage. Customer-facing chat endpoints (`POST /api/v1/chat`, `/chat/stream`) are intentionally excluded.

The backend lives in the sibling repository `../customer-support-agent` (Spring Boot 3.5, Java 21). The API contract is `../customer-support-agent/docs/API/README.md` plus the per-endpoint files beside it. Setup, environment variables, and demo credentials are documented in `README.md`.

## Commands

```bash
npm install
npm run dev        # Vite dev server, strict port 5173
npm run typecheck  # vue-tsc --noEmit
npm run build      # vue-tsc --noEmit && vite build -> dist/
npm run preview    # preview production build, strict port 4173
npm run mock:check # Mock API smoke test (single script; runs all assertions)
```

No linter, formatter, component test runner, or per-test filter is configured. `npm run mock:check` is the only automated test; it starts `mock/server.ts` on an ephemeral HTTP port and exercises every API module. `npm run build` is the full compile/type gate.

## Runtime modes and configuration

- Development defaults to the built-in Mock API via `.env.development` (`VITE_USE_MOCK=true`). `vite.config.ts` enables the Mock plugin only when `mode === 'development'` and `VITE_USE_MOCK === 'true'`; otherwise `/api` is proxied to `VITE_PROXY_TARGET` (default `http://localhost:8080`). Production builds always use the real API (`VITE_USE_MOCK=false`).
- `VITE_API_BASE_URL` defaults to `/api/v1`. `VITE_USE_MOCK` and `VITE_PROXY_TARGET` are dev-only; `VITE_API_BASE_URL` is read in `src/lib/api.ts`.
- Mock state is in-memory inside the Vite server process. Browser reloads keep it, but any Vite server restart — including saving `vite.config.ts` or files under `mock/` — resets it to the seed data in `mock/data.ts`.
- Demo keys map to backend roles: `demo-agent-key` → `AGENT` (`local-agent`), `demo-admin-key` → `ADMIN` (`local-admin`), plus `demo-service-key` → `SERVICE` and `demo-customer-key` → `CUSTOMER` in Mock. The login page offers AGENT/ADMIN presets and a custom-key field.

## Architecture

- **App shell & routing:** `src/main.ts` mounts `src/App.vue` (router view, global toast host, `nimbus:unauthorized` listener). Routes in `src/router/index.ts` use a lazy-loaded child view per page under `AppShell`; `/login` is outside the shell. A `beforeEach` guard redirects unauthenticated users to `/login?redirect=...`. `AppShell` renders navigation, a quick-jump form (recognizes `T...` ticket numbers and `AP...` approval numbers), and keys each routed view by `route.path`, so query changes do not remount a page but a new ticket number does.
- **Session/auth:** `src/lib/session.ts` owns reactive `sessionState.current`, persisted in `localStorage` under `nimbus.dispatch.session.v1`. The key is sent as `X-API-Key`. A 401 response dispatches `nimbus:unauthorized`; `App.vue` clears the session and redirects to `/login?reason=expired`. The UI role is only a hint: `canUseAdminActions()` returns `true` for `ADMIN` and `CUSTOM` (backend decides for custom keys) and `false` only for `AGENT`. Server-side authorization is authoritative; custom keys can still receive 403 from the API.
- **API layer:** `src/lib/api.ts` wraps `fetch`, builds query strings, unwraps `{ code, message, data, traceId, timestamp }`, and throws `ApiError` with backend `message`, HTTP status, business code, and trace ID. `src/types/api.ts` is the single source for API payload types; optional fields are optional because the backend's global `non_null` Jackson setting omits nulls from JSON.
- **Formatting/domain labels:** `src/lib/format.ts` centralizes enum label maps, ticket status transitions, date/number/money/percent/cost formatters, and approval payload parsing (`payloadEntries` parses the JSON-string `payload` field).
- **UI system:** no component library. Global tokens/base classes live in `src/styles/main.css`; each SFC uses scoped styles. Icons are imported individually from `@lucide/vue`; variable fonts are bundled via `@fontsource-variable/*`. There is no component auto-import, so every component/icon referenced in a template must be imported in that SFC's `<script setup lang="ts">` block.
- **State flow in views:** views own their fetch/loading/error state and use sequence counters or `requestSeq` guards to ignore stale responses. Toasts come from `src/lib/toast.ts`. Modals use `ModalShell` (Escape/backdrop close, body scroll lock), `ConfirmDialog` for destructive confirmations, and `CreateTicketModal` for shared ticket creation from dashboard/tickets views.

## Module-specific behavior to preserve

- **Tickets list (`TicketsView`):** URL query (`status`, `customerNo`, `page`) is the filter source of truth. Backend semantics: if `status` is sent, `customerNo` is ignored. The UI therefore makes the two filters mutually exclusive — choosing a status clears `customerNo`; submitting a customer search drops `status` — and never sends both. Page size is local state (`10/20/50`).
- **Ticket detail (`TicketDetailView`):** `GET /tickets/{ticketNo}` already returns messages, traces, and approvals; the separate traces endpoint is used only by the explicit “refresh traces” action. Status changes are limited to `TICKET_TRANSITIONS`; `CLOSED` is terminal. Takeover/reply/release are AGENT/ADMIN-only; the composer is available only while `humanHandled && !isClosed`, and reply/release only succeed for the operator recorded as `handledBy`. Pending approvals link to `/approvals?open={approvalNo}` rather than duplicating decision UI here.
- **Approvals (`ApprovalsView`):** list/detail support filters/tabs, pagination, and a slide-over drawer driven by the `open` query param so dashboard/ticket links deep-link into a specific approval. Decisions are only allowed for `ADMIN` (or attempted with `CUSTOM`); `decidedBy` is required by the API and prefilled from the current session name. `payload` is a JSON string, displayed as parsed key/value rows with a raw-JSON toggle. The decision modal renders above the drawer; Escape handling ignores drawer close while the modal is open.
- **Conversations (`ConversationsView`):** there is no list-conversations API. The left list is derived from `GET /tickets?page=0&size=100` (deduped by `conversationId`, newest `updatedAt` wins); any other conversation ID can be opened manually. Selecting a conversation syncs to `?conversationId=`. Clearing memory calls `DELETE /chat/{conversationId}/memory`, which returns no data; the “cleared” badge is tracked only in local component state and does not imply server state can be queried. Persisted messages remain visible after clearing.
- **Orders (`OrdersView`):** the customer order list returns `[]` for unknown customers and is not paginated. Detail and logistics endpoints require `customerNo` as a query parameter; missing/wrong-owner orders return 404. URL query (`customerNo`, `orderNo`) drives loading; the page defaults to `CUST-001` and canonicalizes the URL to include the selected order. Logistics exposes only a derived `latestEvent`, not a real tracking timeline.
- **Knowledge (`KnowledgeView`):** `POST /knowledge/search` requires a non-empty `query`, `topK` 1–10 (default 4); empty results must be shown as “no hit”, never filled with fabricated answers. Reindex is ADMIN/SERVICE-only in the backend and can return 409 when vector search is not enabled; the UI surfaces that message plus a configuration hint.
- **Evaluation (`EvaluationView`):** one endpoint runs the fixed 25-case suite synchronously and rolls back its data. Results are cached per tab in `sessionStorage` (`nimbus.evaluation.last.v1`) so navigating away and back preserves the last report; there is no server-side history. Reruns are disabled while in flight; AGENT users can view cached results but not run.
- **Usage (`UsageView`, `TokenBreakdown`):** `from`/`to` must be ISO-8601 instants with timezone and the interval is `[from, to)`; `datetime-local` inputs are converted with `toISOString()`, and custom ranges require `from < to`. Presets compute their bounds when clicked. Cost is shown to 6 decimals without assuming a currency because units follow backend rate configuration. `TokenBreakdown` provides both the single-hue bar view and an equivalent table view (charts are hand-built CSS/SVG, no chart library).

## Mock API constraints

- `mock/data.ts` holds seed data (18 tickets, 11 orders, 5 approvals, knowledge docs, 25 evaluation cases, usage records) generated relative to `BOOT_TIME`. `mock/server.ts` implements auth, role checks, validation, state machines, pagination, and error codes matching the API docs; `mock/plugin.ts` mounts it under `/api/v1` in Vite; `mock/smoke.ts` tests it over real HTTP.
- `npm run mock:check` runs Node directly with type stripping (`--experimental-strip-types`), importing `mock/server.ts` and `mock/data.ts` without Vite. Keep Mock runtime imports relative with explicit `.ts` extensions (e.g. `import … from './data.ts'`), keep imports from `../src/types/api` type-only, and avoid TypeScript runtime-only syntax (enums, parameter properties) and `@/` aliases in Mock files. Vite handles the same files fine, but Node type stripping does not.
- Mock state is shared across all requests for the life of the handler. Sequence/order of mutations matters for assertions in `smoke.ts`; when adding an endpoint, add both handler logic and a smoke assertion, and keep error HTTP status + business `code` aligned with the API docs.

## Reference

`README.md` documents page-to-API mapping, setup, environment variables, production build/deployment notes, and real-backend caveats (including Java 21 and network/CORS expectations). Update it when adding pages, scripts, or environment variables.
