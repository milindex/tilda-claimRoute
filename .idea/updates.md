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
- [x] Header quick search: service-backed claim ID / name / combined search with keyboard combobox (current branch, merge pending)

---

## Phase E2E — Playwright (`feat/e2e`)

- [x] `@playwright/test` dev dependency installed + Chromium/headless shell downloaded (changes currently unstaged in `package.json` / `package-lock.json`).
- [ ] `playwright.config.ts`: baseURL `http://localhost:3000` (use `localhost`, not `127.0.0.1`, unless allowedDevOrigins is in place), Chromium project, `webServer` running build+start (`npm run build && npm run start`) with deterministic env (`MOCK_LATENCY_MIN_MS=0`, `MOCK_LATENCY_MAX_MS=0`, `MOCK_FAILURE_RATE=0`, `ADMIN_USERNAME=admin`, `ADMIN_PASSWORD=admin`, `AUTH_SECRET=e2e-secret`), HTML report, artifacts on failure.
- [ ] Add scripts: `test:e2e` (`playwright test`), optionally `test:e2e:ui`; add `e2e/` and `playwright.config.ts` to tsconfig include; keep Vitest include scoped to `tests/**`.
- [ ] E2E specs (at minimum):
  - [ ] Auth: unauthenticated redirect to `/login?next=...`, invalid credentials error, valid `admin`/`admin` login → `/` (dashboard), sign out → `/login`, protected routes redirect.
  - [ ] Dashboard at `/`: summary line, breakdown panels, "Open claims queue" → `/queue`, "Register claim" → `/claims/new`, "View reports" → `/reports`.
  - [ ] Queue at `/queue`: initial 120 claims / 25 per page / "Showing 1 to 25 of 120 claims"; direct load `/queue?page=5` shows rows 5 (20 rows, no stuck skeleton); search debounce + URL `q`; multi-select filters (status/queue/type/flag); sort select + direction + header aria-sort + priority; pagination Next/Prev, page clamp, page reset on filter/search; empty state + Clear filters; mobile card list below 768px; keyboard `/`, `j`, `k`, `?`, `Esc`; `?scale=large` worker mode loading + pagination (known limitation: generated IDs not in detail service).
  - [ ] Header quick search: search by claim ID, by claimant name, combined tokens; click result → `/claims/[id]`; ArrowDown/Enter; no-match message; hidden on `/login`.
  - [ ] Claim registration `/claims/new`: validation errors, successful registration → `/claims/[id]` detail (new claim visible, flags/routing/priority/audit opened+routed), new claim appears in `/queue` after invalidation; refreshing detail loses in-memory claim (documented limitation).
  - [ ] Claim detail `/claims/[id]`: header/amounts/priority/flags disclosure (aria-expanded), routing reasons, documents mismatch, audit timeline; start review; request information; receive info; reroute; approve validation + success toast + focus heading + audit pending/settled; deny (destructive, denial reason); add note; version conflict path if reproducible; `?simulate=error` dev-only error + Retry; missing claim → not-found page.
  - [ ] Reports `/reports`: headline figures, queue load bars/counts, status table, 14-day decisions, denial reasons, Download CSV (filename/content), loading/error/empty states.
  - [ ] Assistant panel: heading, AI icon, no "Simulated" badge, caption, sr-only full text, typewriter reveal, Regenerate, reduced motion.
  - [ ] P4 features: `?scale=large`; `?debug=1` telemetry panel (Clear/Copy JSON); footer version/status/current time (no "All data is fictional.").
  - [ ] Accessibility smoke: skip link, landmarks, labelled controls, keyboard dialog focus/validation.
- [ ] Run E2E repeatedly; fix any product issues on feature branch.
- [ ] Update `docs/DECISIONS.md`, `README.md` Testing/accessible sections (E2E command/scope/coverage), commit, push, PR merge into `main`.

---

## Phase P5 — Backlog (`feat/p5-backlog`) — optional / after E2E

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
