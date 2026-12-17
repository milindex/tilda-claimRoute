# ClaimRoute — Remaining Work (phase-wise)

Last updated: 17 Dec 2026 (current branch: `feat/p4-advanced`)

Status legend: `[ ]` todo, `[~]` in progress, `[x]` done.

---

## Phase P4 — Advanced (current branch `feat/p4-advanced`)

- [x] CSV export: `src/domain/csv.ts` (`toCsv` quoting/escaping) + `DownloadCsvButton` wired into Reports decisions panel (`claimroute-decisions-YYYY-MM-DD.csv`).
- [x] Telemetry + Debug panel: `src/services/telemetry.ts` ring buffer (capacity 20), `withTelemetry` wrapping the `claimService` singleton, `DebugPanel` (`?debug=1`, dev only, collapsible, Clear, Copy JSON + fallback), mounted in layout.
- [x] Tests: `tests/domain/csv.test.ts`, `tests/services/telemetry.test.ts`.
- [x] Footer update: removed "All data is fictional."; added version `v0.1.0`, Environment: Demo, Data resets on reload, Status: Operational, live Current time (UTC).
- [~] Web Worker path (`?scale=large`): `src/domain/query.ts` (`runQuery`), `src/workers/queryWorker.ts`, `src/data/largeDataset.ts` (20,000 claims), `src/features/queue/useWorkerQuery.ts`, QueueWorkspace large mode + URL preservation of `scale=large`, `tests/domain/query.test.ts`. Agent P4-B finishing verification; remove temporary `__tmp_*` test files once done.
- [ ] Lead finalize P4:
  - [ ] Remove any temporary test files (`tests/**/__tmp_*.test.*`).
  - [ ] Run full `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
  - [ ] Runtime smoke: `/`, `/?scale=large` (20k claims + worker), `/reports` CSV download, `?debug=1` panel, `/claims/[id]`.
  - [ ] Update `docs/DECISIONS.md` (P4 decisions + build log Step 7) and `README.md` (shipped items, footer/version, testing counts, next steps/limitations).
  - [ ] Commit, push, open PR, merge into `main` (no direct pushes to `main`).

---

## Phase P5 — Backlog (`feat/p5-backlog`)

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
- [ ] Update `docs/DECISIONS.md` (P5 decisions + build log Step 8) and `README.md` shipped list (remove P5 items from "what next"/limitations).
- [ ] Commit, push, PR merge into `main`.

---

## Phase E2E — Playwright (`feat/e2e`)

- [ ] Install `@playwright/test` (dev dependency) and browser binaries (`npx playwright install chromium`; confirm download works in this environment).
- [ ] `playwright.config.ts`: baseURL `http://127.0.0.1:3000`, Chromium project, `webServer` running production build + start (`npm run build && npm run start`) with deterministic env (`MOCK_LATENCY_MIN_MS=0`, `MOCK_LATENCY_MAX_MS=0`, `MOCK_FAILURE_RATE=0`, `ADMIN_USERNAME=admin`, `ADMIN_PASSWORD=admin`, `AUTH_SECRET=e2e-secret`), HTML report, artifacts on failure.
- [ ] Add scripts: `test:e2e` (`playwright test`), optionally `test:e2e:ui`; add `e2e/` to tsconfig include if needed; keep Vitest `include` scoped to `tests/**` so specs don't collide.
- [ ] E2E specs (at minimum):
  - [ ] Auth: unauthenticated redirect to `/login?next=...`, invalid credentials error, valid `admin`/`admin` login → `/dashboard`, sign out → `/login`, protected route redirects.
  - [ ] Dashboard: summary line, queue/status panels, links to Queue and Reports.
  - [ ] Queue: initial 120 claims / 25 per page / "Showing 1 to 25 of 120 claims"; search debounce + URL `q`; multi-select filters (status/queue/type/flag); sort select + direction + header aria-sort; pagination Next/Prev, page clamp, page reset on filter/search; empty state + Clear filters; mobile card list below 768px; keyboard `/`, `j`, `k`, `?`, `Esc`.
  - [ ] Claim detail: header/amounts/flags disclosure (aria-expanded), routing reasons, documents mismatch, audit timeline; start review; request information; receive info; reroute; approve validation + success toast + focus heading + audit pending/settled; deny (destructive, denial reason); add note; version conflict path (if reproducible); `?simulate=error` dev-only error + Retry; not-found page.
  - [ ] Reports: headline figures, queue load bars/counts, status table, 14-day decisions, denial reasons, Download CSV (filename/content), loading/error/empty states.
  - [ ] Assistant panel: heading, AI icon, no "Simulated" chip, caption, sr-only full text, typewriter reveal, Regenerate, reduced motion.
  - [ ] P4 features: `?scale=large` 20k claims loading + worker query/pagination/filter; `?debug=1` telemetry panel (Clear/Copy JSON); footer version/status/time.
  - [ ] Accessibility smoke: skip link, keyboard dialog focus/validation, landmarks/labels; optional axe check if dependency allowed.
- [ ] Run E2E repeatedly; fix any product issues on feature branch; document any browser install limitation if it cannot run here.
- [ ] Update `docs/DECISIONS.md`, `README.md` Testing section (E2E command/scope/coverage), commit, push, PR merge into `main`.

---

## Phase Final verification & release (Step 9)

- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` (if browser available), `npm run build` all exit 0.
- [ ] Update `docs/DECISIONS.md` build log with every step + deviations/cut items (Docker build unverified locally, React Profiler check not run, P4/P5/E2E shipped status).
- [ ] Update `README.md`: final shipped/cut list, exact test counts, next steps, known limitations (remove items that shipped).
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
