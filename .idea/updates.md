# ClaimRoute — Remaining Work (phase-wise)

Last updated: 17 Dec 2026 (current branch: `feat/header-quick-search` → next `feat/e2e`)

Status legend: `[ ]` todo, `[~]` in progress, `[x]` done.

---

## Completed phases

- [x] Setup, auth/login, protected dashboard (PR #2)
- [x] P1 baseline queue + claim detail + decisions (PR #3, tag `baseline`)
- [x] P2 differentiators: tokens, priority, assistant, shortcuts, optimistic decisions (PR #4, tag `differentiators`)
- [x] P3 pagination, deferred search, reports (PR #5, tag `scale`)
- [x] Step 5 tests: Vitest/RTL 166 tests (PR #6)
- [x] Step 6 ship: Dockerfile, compose, README (PR #7)
- [x] P4 advanced: CSV export, telemetry + DebugPanel, Web Worker `?scale=large`, footer version/status/live clock, Simulated badges removed (PR #8)
- [x] Route restructure: dashboard at `/`, queue at `/queue`, login default `/`, proxy `_next/` matcher + allowedDevOrigins (PR #9)
- [x] Claim registration: `createClaim` service, `/claims/new` form, entry buttons, tests (PR #10)
- [x] Header quick search: service-backed claim ID / name / combined search with keyboard combobox (PR #11)
- [x] E2E Playwright: config + 5 specs / 17 tests passing (current branch `feat/e2e`, merge pending)

---

## Phase E2E — Playwright (`feat/e2e`) — DONE

- [x] `@playwright/test` + Chromium/headless shell installed; config with production build webServer, deterministic env, HTML report, artifacts.
- [x] Scripts `test:e2e` / `test:e2e:ui`, tsconfig includes, `.gitignore` for artifacts.
- [x] Specs: auth/shell, queue (first page/search/clear, `?page=5` + clamp, filters/empty, pagination/sort, mobile cards, shortcuts, `?scale=large`), claim detail (flag disclosure, approve validation/success, request info/receive info, missing claim), claim registration (validation, create → detail → quick search → queue 121 + search), reports (sections + CSV download), quick search + assistant.
- [ ] Remaining E2E nice-to-haves (not required for green suite): reroute/deny/add-note flows, `?simulate=error` in a dev-mode project, debug panel (dev only), reduced-motion, accessibility/axe checks.

---

## Phase P5 — Backlog (`feat/p5-backlog`) — optional / next

- [ ] Bulk actions (`AGENT.md` §21.16):
  - [ ] Row checkbox per queue row with accessible name `Select claim CLM-…`; header checkbox selects all claims on current page with `aria-checked="mixed"` for partial selection.
  - [ ] Bulk bar when selection non-empty: `{n} selected`, actions `Reroute`, `Add note`, `Clear selection`.
  - [ ] Apply bulk reroute/note through `submitDecision`, only for claims where `allowedActions` permits; report skipped claims with reasons in the live region: `Applied to {n} claims. {m} skipped: {reasons}.`
  - [ ] Selection clears when filters/search/page changes; held in component state (not URL).
  - [ ] Tests: bulk reroute skips disallowed-status claims; header checkbox `mixed` state with partial selection.
- [ ] Saved filter views (`AGENT.md` §21.17):
  - [ ] Service interface: `saveView(view)`, `listViews()`, `deleteView(id)` backed by the in-memory store (simulated, resets on reload).
  - [ ] Views menu listing saved views; selecting navigates to its query string; `Save current view` asks for a name (2–40 chars).
  - [ ] `Copy link` writes the full current URL to clipboard inside try/catch; on failure show the URL in a text field for manual copy; toast confirmation.
  - [ ] Tests: save view + reload URL restores same filters; name validation rejects 1 and 41 characters.
- [ ] Update `docs/DECISIONS.md` (P5 decisions + build log) and `README.md` shipped list.
- [ ] Commit, push, PR merge into `main`.

---

## Phase Final verification & release (Step 9)

- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build` all exit 0.
- [ ] Update `docs/DECISIONS.md` build log with every step + deviations/cut items (Docker build unverified locally, React Profiler check not run, P4/P5/E2E shipped status).
- [ ] Update `README.md`: final shipped/cut list, exact test counts, next steps, known limitations (remove items that shipped; include E2E command).
- [ ] Confirm all work merged to `main` via PRs and no direct pushes to `main`; working tree clean.
- [ ] Optional: final git tag (e.g. `v1.0`) and push.

---

## Future / out of scope (documented in README)

- Real backend + PostgreSQL, server-side pagination, API routes.
- Append-only audit with hash chaining/tamper evidence.
- Real auth (password hashing, sessions, RBAC, reviewer identity).
- Document storage/upload/viewing; OCR; real fraud detection.
- Multi-tenant isolation, audit exports, observability.
- Configurable routing rules in a database.
- Virtualisation for very large queues; saved custom report ranges.
