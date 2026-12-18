# ClaimRoute

A claims triage and review workspace where a claims adjuster works a queue of simulated insurance claims, sees why each claim was routed and flagged, records a decision, and leaves an audit trail.

## Run it

Demo login: `admin` / `admin` (`ADMIN_USERNAME` / `ADMIN_PASSWORD`). The deployed URL is in the submission email.

Locally (Node.js 22+):

```bash
npm install
cp .env.example .env.local   # set a long random AUTH_SECRET
npm run dev
```

Open http://localhost:3000. `/login` is the entry point; `/` is the dashboard, `/queue` the claims queue, `/claims/new` registers a claim. Production-mode locally: `npm run build && npm start`.

## Problem

Incoming claims need sorting by complexity and risk so simple ones are fast-tracked and risky ones get specialist attention. Without explicit reasons, adjusters re-derive triage logic and decisions are hard to audit. ClaimRoute makes routing and flags visible, supports fast review, and records every state change in an append-only history.

## Intended user

A claims adjuster at a general insurer handling auto and property claims. They work a daily queue and need speed, clear routing reasons, and a trustworthy record of decisions.

## What the app does

- Admin login with a signed HttpOnly cookie (`src/proxy.ts` + server-side session checks).
- Protected `/` dashboard and paginated `/queue` with search, four multi-select filters, sort/direction, priority score, and URL-synced state.
- Header quick search by claim ID, name, or combined tokens.
- Claim detail at `/claims/[id]`: amounts, priority breakdown, expandable flags, routing reasons, documents, audit timeline.
- Register new claims at `/claims/new` (policy reuse/create, flags, routing, opening audit).
- Decisions: start review, request/mark info received, reroute, approve, deny, add note — validated dialogs, optimistic updates, rollback, version-conflict handling.
- Bulk reroute/add note, saved filter views, copy link, simulated review assistant, keyboard shortcuts (`/`, `j`, `k`, `?`, `Esc`).
- `/reports`: approval rate, median hours to first decision, queue load bars, status counts, 14-day decisions, denial reasons, CSV download.

## How I arrived at it

I started from the adjuster's workflow: define domain rules first, expose them through one service boundary, then build queue and detail views on top. Work landed in small feature branches and PRs (`baseline` → `differentiators` → `scale` → tests → README → advanced → E2E → backlog). `docs/DECISIONS.md` records assumptions and trade-offs; `.idea/updates.md` shows the plan.

## Architecture

```
src/
  app/         Routes (/login, /, /queue, /claims/new, /claims/[id], /reports), proxy.ts, layout
  domain/      Pure rules: flags, routing, lifecycle, decisions, audit, selectors, urlState, scoring, assistant, paginate, reports
  services/    ClaimService interface, mock implementation, in-memory store, telemetry
  data/        Seeded Faker generators, descriptions, 12 fixtures, buildDataset, 20k large dataset
  features/    Queue, claim-detail, dashboard, reports, claim-intake, debug, shared hooks
  components/  shadcn/ui (Base UI) primitives and shared badges/states
  lib/         Formatting, auth session/actions, query client
```

`domain/` is pure logic without React/storage. `services/` is the only data access point and returns deep copies. `features/` combines rules with TanStack Query hooks. `app/` wires routes, auth, and the shell.

## Data flow

Component → TanStack Query hook → `claimService` → simulated latency + in-memory store seeded from deterministic Faker data. Decisions run through pure `applyDecision` (version/lifecycle checks, new claim + audit entry); the service replaces the claim and appends the entry. Query invalidation refreshes detail/list/audit/reports. Optimistic updates predict with the same pure function and roll back on error.

## Key technical decisions

| Decision          | Choice                                          | Reason                               | Trade-off                        |
| ----------------- | ----------------------------------------------- | ------------------------------------ | -------------------------------- |
| Framework         | Next.js 16.5 App Router + `proxy.ts`            | Server routes and one auth gate      | Static export not supported here |
| Business logic    | Pure functions in `src/domain/`                 | Deterministic, UI-independent        | More plumbing                    |
| Data access       | `ClaimService` interface + mock                 | Components never see data; swappable | Mock latency/failure paths       |
| Filters and sort  | URL query params                                | Shareable, reload-safe views         | Debounced URL writes             |
| Search/pagination | Client-side, 25 per page                        | Simple for 120 claims                | Needs server paging at scale     |
| Concurrency       | `expectedVersion` token                         | Prevents silent overwrites           | Conflicts need a refresh         |
| Fake data         | Faker fixed seed + 12 fixtures                  | Reproducible demos/edge cases        | Fixtures must track rules        |
| Auth              | Env admin credentials, HMAC cookie, proxy guard | Simulated gate without backend       | Single admin, no RBAC            |

More detail: [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Libraries and why

| Library                              | Why                                        |
| ------------------------------------ | ------------------------------------------ |
| Next.js 16.5, React 19, TypeScript   | App Router, strict typing, server auth     |
| Tailwind v4 + shadcn/ui (Base UI)    | Accessible primitives with tokens          |
| TanStack Query v5, TanStack Table v8 | Caching, optimistic mutations, table state |
| zod v3, react-hook-form, resolvers   | URL/decision/claim form validation         |
| date-fns, lucide-react, sonner       | Dates, icons, toasts                       |
| @faker-js/faker, Vitest, Playwright  | Seeded data, unit/component, E2E tests     |

## Testing

```bash
npm test            # Vitest: 28 files, 234 tests
npm run test:e2e    # Playwright: 17 browser tests
npm run typecheck
npm run lint
npm run build
```

Covered: domain rules, seed invariants, mock service/telemetry, optimistic rollback, queue search/pagination/bulk, saved views, dialogs, shortcuts, assistant/typewriter, quick search; E2E covers auth, queue (deep link, mobile, shortcuts, `?scale=large`), decisions, registration, reports/CSV, quick search. Not covered: visual regression, real screen-reader pass, dev-only `?simulate=error`/debug panel.

## Accessibility

Skip link, semantic landmarks, focus rings, labelled controls, text plus icon for status/severity, `aria-live` result counts, `aria-sort`, `aria-current` pagination, labelled dialogs with error associations, reduced-motion support.

Keyboard walkthrough: (1) Tab reaches **Skip to main content** first on `/queue`; (2) operate search/filters/sort/multi-selects with Enter/Space, arrows, Esc; (3) `/` focuses search; (4) `j`/`k` move row links, Enter opens; (5) submit a decision, check validation announcements and focus returning to the claim heading; (6) conflict keeps values and shows **Refresh claim**; (7) `?` opens shortcuts, Esc closes.

## Assumptions and trade-offs

- In-memory mock: decisions, new claims, views, audit entries reset on reload.
- 120 claims filtered/sorted/paginated client-side with no virtualisation; optional `?scale=large` runs a Web Worker over 20,000 generated claims whose detail links are not in the service store.
- One env admin with a signed (not encrypted) cookie; no directory, roles, or reviewer switching.
- `/` dashboard, `/queue` queue; simulated banners/badges removed; header reads "Super Admin".
- React Profiler before/after check not run in this environment.

## What I would build next

- Real backend (PostgreSQL), server pagination, API routes.
- Hash-chained audit; real auth (hashing, sessions, RBAC, reviewer identity).
- Document storage/viewing, multi-tenant isolation, audit exports.
- Docker/OCI image and managed container deployment.
- Observability, configurable routing rules, visual/axe checks.
- Virtualisation for large queues.

## Known limitations

- Reload resets decisions, new claims, views, audit entries; no backend, OCR, fraud detection, or document viewer.
- Single admin login with no permission model.
- `next start` warns with `output: standalone` but works.
- `/reports` recomputes aggregates client-side.
