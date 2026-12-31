# AGENTS.md

Vue 3 + Vite + TypeScript admin SPA for the Nimbus customer-support system. The backend is the sibling repo `../customer-support-agent` (Spring Boot 3.5, Java 21); API contract at `../customer-support-agent/docs/API/README.md`. `CLAUDE.md` holds the detailed per-page behavior guide, `README.md` the page-to-API mapping and env vars — update both when adding pages, scripts, or env vars.

## Commands

- `npm run build` — the full gate: `vue-tsc --noEmit` + Vite build. Run it before declaring any change done.
- `npm run typecheck` — types only.
- `npm run mock:check` — the only automated test (assertions over real HTTP against the in-repo mock). There is no linter, formatter, unit-test runner, or CI in this repo.
- Suggested order when touching `mock/`: `npm run mock:check`, then `npm run build`.
- Dev server uses strict port 5173; preview 4173.

## Mock runtime constraints (`mock/`)

`npm run mock:check` runs `mock/smoke.ts` under Node's `--experimental-strip-types`, NOT through Vite. So inside `mock/` files:

- Relative imports must include the `.ts` extension (e.g. `from './data.ts'`).
- Imports from `../src/...` must be type-only.
- No TypeScript runtime-only syntax (enums, parameter properties) and no `@/` alias.

Other mock gotchas:

- Mock state lives in the Vite dev-server process memory; any server restart — including saving `mock/` or `vite.config.ts` — resets it to the seed in `mock/data.ts`.
- Smoke assertions hardcode seed counts (e.g. `TOTAL === 18`), so changing `mock/data.ts` requires updating `mock/smoke.ts` in the same change.
- New endpoint = handler in `mock/server.ts` + assertion in `mock/smoke.ts`, with HTTP status and business `code` aligned to the API docs.

## Backend contract pitfalls

- `src/types/api.ts` is the single source for API payload types. The backend's global Jackson `non_null` setting omits null fields — every optional field needs a UI fallback.
- `GET /tickets`: if `status` is sent, `customerNo` is ignored. The UI keeps the two filters mutually exclusive; never send both in one request.
- Auth is the `X-API-Key` header (key persisted in `localStorage`). A 401 dispatches `nimbus:unauthorized`, which clears the session and redirects to `/login?reason=expired`.
- Client-side chat endpoints (`POST /api/v1/chat`, `/chat/stream`) are intentionally out of scope here.

## Frontend architecture facts

- `AppShell` keys the routed view by `route.path`: query-param changes do NOT remount a page, but a path change does. Don't add per-param watches that assume a remount (e.g. watching `route.params.ticketNo` in the detail view is dead code).
- No component auto-import: every component and icon used in a template must be imported in that SFC's `<script setup lang="ts">`.
- No UI library. Design tokens and base classes live in `src/styles/main.css`; SFC styles are scoped.
- List views (tickets / approvals / orders / conversations) treat URL query as the source of truth for filters — mutate via `router.replace`, never via local-only state. Async loads guard against stale responses with a module-local `Seq` counter (check `seq !== latest` after each `await`).
- Shared helpers already exist in `src/lib/` — `useCopyFeedback` (clipboard + toast + timed check mark, `clipboard.ts`), `pageWindow` (`pagination.ts`), `approvalStatusTone` (`format.ts`), `sessionLabel` (`session.ts`). Reuse them instead of re-implementing copy feedback, pagination windows, or status tone maps.
- Dev defaults to the built-in Mock (`.env.development` `VITE_USE_MOCK=true`); with it off, `/api` proxies to `VITE_PROXY_TARGET` (default `http://localhost:8080`). Production builds always use the real API (`VITE_API_BASE_URL=/api/v1`).
