# ClaimRoute — Remaining Work (phase-wise)

Last updated: 17 Dec 2026 (current branch: `feat/p5-backlog` → merge pending)

Status legend: `[ ]` todo, `[~]` in progress, `[x]` done.

---

## Completed

- [x] Setup, auth/login, protected dashboard (PR #2)
- [x] P1 baseline queue + claim detail + decisions (PR #3, tag `baseline`)
- [x] P2 differentiators: tokens, priority, assistant, shortcuts, optimistic decisions (PR #4, tag `differentiators`)
- [x] P3 pagination, deferred search, reports (PR #5, tag `scale`)
- [x] Step 5 tests: Vitest/RTL (PR #6)
- [x] Step 6 ship: Dockerfile, compose, README (PR #7)
- [x] P4 advanced: CSV, telemetry + DebugPanel, Web Worker `?scale=large`, footer update (PR #8)
- [x] Route restructure: dashboard `/`, queue `/queue`, badges removed, dev HMR fix (PR #9)
- [x] Claim registration: `createClaim` service + `/claims/new` + entry points (PR #10)
- [x] Header quick search (PR #11)
- [x] E2E Playwright: config + 5 specs / 17 tests passing (PR #12)
- [x] P5 backlog: bulk actions + saved filter views (current branch, merge pending; 28 Vitest files / 234 tests)

---

## Phase Final verification & release (Step 9) — remaining

- [ ] Re-run after P5 merge on `main`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build` all exit 0.
- [ ] Update `docs/DECISIONS.md` final build log row + deviations/cut notes (Docker build unverified locally, React Profiler not run, dev-only debug/simulate not E2E-covered, large-mode detail limitation).
- [ ] Update `README.md` final shipped/cut wording (keep under 1,200 words): test counts, P5 shipped, E2E command, next steps, limitations.
- [ ] Confirm working tree clean and all work merged to `main` via PRs (no direct pushes to `main`).
- [ ] Tag final release on `main` (e.g. `v1.0`) and push tag.

### Optional polish (not blocking)

- [ ] E2E specs for bulk actions and saved views UI; reroute/deny/add-note decision dialogs; `?simulate=error` under a dev-mode Playwright project; debug panel (`?debug=1`, dev only); reduced-motion.
- [ ] Add a component test for DownloadCsvButton/DebugPanel (logic covered by csv/telemetry tests).
- [ ] Revisit `next start` warning with `output: standalone` in Playwright webServer (use standalone server or accept warning).
- [ ] Visual/screen-reader pass against the updated footer/header/quick search.

---

## Future / out of scope (documented in README)

- Real backend + PostgreSQL, server-side pagination, API routes.
- Append-only audit with hash chaining/tamper evidence.
- Real auth (password hashing, sessions, RBAC, reviewer identity).
- Document storage/upload/viewing; OCR; real fraud detection.
- Multi-tenant isolation, audit exports, observability.
- Configurable routing rules in a database.
- Virtualisation for very large queues; saved custom report ranges.
