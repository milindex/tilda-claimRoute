# ClaimRoute

A claims triage and review workspace where an adjuster works a queue of simulated insurance claims, sees why each claim was routed and flagged, records a decision, and leaves an audit trail.

## Run it

With Docker (multi-stage standalone image):

```bash
docker compose up --build
```

Open http://localhost:3000 and sign in with `admin` / `admin`. Override `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `AUTH_SECRET` for shared demos.

Locally (Node.js 22+):

```bash
npm install && npm run dev
```

Copy `.env.example` to `.env.local` (gitignored) and set `ADMIN_USERNAME=admin`, `ADMIN_PASSWORD=admin`, and a long random `AUTH_SECRET`. `/login` is the entry point; `/` is the post-login dashboard and `/queue` is the claims queue.

## Problem

Incoming claims need sorting by complexity and risk so simple claims are fast-tracked and risky ones get specialist attention. Without explicit reasons, adjusters re-derive triage logic and decisions are hard to audit. ClaimRoute makes routing and flags visible and records every state change.

## Intended user

A claims adjuster at a general insurer handling auto and property claims. They work a daily queue and need speed, clear routing reasons, and a trustworthy record of decisions.

## What the app does

- Gates the app behind an env-based admin login with a signed HttpOnly cookie.
- Shows a protected `/` dashboard overview and a paginated, filterable, sortable queue at `/queue`.
- Searches by ID, claimant, policy, or description with deferred filtering and URL-synced state.
- Header quick search finds claims by ID, name, or combined tokens.
- Shows claim detail with amounts, priority score, expandable flags, routing reasons, documents, and audit timeline.
- Registers claims at `/claims/new` (validated form; policy reuse/create, flags, routing, opening audit).
- Supports start review, request/mark info received, reroute, approve, deny, and add note with validated dialogs, conflict handling, and optimistic rollback.
- Adds a simulated review assistant, shortcuts (`/`, `j`, `k`, `?`, `Esc`), and `/reports`.

## Architecture

```
src/
  app/         Routes (/login, /, /queue, /claims/new, /claims/[id], /reports), proxy.ts, layout, providers
  domain/      Pure rules: flags, routing, lifecycle, decisions, audit, selectors, urlState, scoring, assistant, paginate, reports
  services/    ClaimService interface, mock implementation, in-memory store, errors
  data/        Seeded Faker generators, description bank, 12 fixtures, buildDataset
  features/    Queue, claim-detail, dashboard, reports, shared hooks and shortcuts
  components/  shadcn/ui (Base UI) primitives and shared badges/states
  lib/         Formatting, cn helper, auth session/actions, query client
```

`domain/` is pure logic; `services/` is the only data access point (deep copies); `features/` combines rules with TanStack Query; `app/` wires routes, auth, and the shell.

## Data flow

A component calls a TanStack Query hook → `claimService` → mock latency + in-memory store seeded by deterministic Faker data. Decisions run through pure `applyDecision` (version/lifecycle checks, new claim + audit entry); the service replaces the claim and appends the entry. Query invalidation refreshes detail, list, and reports. Optimistic updates predict with the same function and roll back on error.

## Key technical decisions

| Decision          | Choice                                            | Reason                                | Trade-off                                |
| ----------------- | ------------------------------------------------- | ------------------------------------- | ---------------------------------------- |
| Framework         | Next.js 16.5 App Router + `proxy.ts`              | Modern server routes and one gate     | Newer than the spec's 15.x baseline      |
| Business logic    | Pure functions in `src/domain/`                   | Deterministic and UI-independent      | More plumbing between layers             |
| Data access       | `ClaimService` interface + mock                   | Components never see data; swappable  | Mock latency/failure paths to maintain   |
| Filters and sort  | URL query parameters                              | Shareable, reload-safe views          | Debounced URL writes add complexity      |
| Search/pagination | Client-side, 25 per page                          | Simple for 120 claims                 | Needs server paging for large datasets   |
| Concurrency       | `expectedVersion` token                           | Prevents silent overwrites            | Conflicts require a refresh              |
| Fake data         | Faker fixed seed + 12 fixtures                    | Reproducible demos and edge cases     | Fixtures must stay in sync with rules    |
| Auth (requested)  | Env admin credentials, HMAC cookie, proxy + guard | Simple simulated gate without backend | Single admin, no real RBAC               |
| Container         | Multi-stage Node 22 Alpine standalone             | Small non-root runtime, healthcheck   | Docker not installed in this environment |

Deviations and assumptions are in [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Libraries and why

| Library                              | Why                                           |
| ------------------------------------ | --------------------------------------------- |
| Next.js 16.5, React 19, TypeScript   | App Router, strict typing, standalone output  |
| Tailwind v4 + shadcn/ui (Base UI)    | Accessible primitives with design tokens      |
| TanStack Query v5, TanStack Table v8 | Caching, optimistic mutations, headless table |
| zod v3, react-hook-form, resolvers   | URL state and decision form validation        |
| date-fns, lucide-react, sonner       | Dates, icons, toast notifications             |
| @faker-js/faker                      | Seeded fictional generation                   |
| Vitest, Testing Library, jsdom       | Unit, service, and component tests            |

## Simulated data disclosure

All claims, people, policies, amounts, documents, and audit entries are fictional, generated from a fixed seed or hand-written. No real claimant, policyholder, or insurer data is shown. Login is a demo gate, not real authentication.

## Testing

```bash
npm test            # 20 files, 166 tests
npm run test:watch
npm run typecheck
npm run lint
npm run build
```

Covered: domain rules (flags, routing, lifecycle, decisions, audit, selectors, URL state, scoring, assistant, pagination, reports), seed determinism, fixture assertions, mock service, optimistic rollback, queue search/pagination, dialog validation/version conflict, shortcuts, typewriter/reduced motion. Not covered: browser E2E, visual regression, and later extension tests.

## Accessibility

The shell has a skip link, semantic landmarks, focus rings, labelled controls, text plus icon for statuses/flags, `aria-live` result counts, `aria-sort` headers, `aria-current` pagination, labelled dialogs with error associations, and reduced-motion support. Automated tests cover shortcuts, dialogs, and keyboard controls.

Keyboard checklist: (1) on `/queue`, Tab reaches **Skip to main content** first; (2) operate search, filters, sort, and multi-selects with Enter/Space, arrows, Esc; (3) `/` focuses search; (4) `j`/`k` move through row links, Enter opens; (5) submit a decision, confirm validation announcements and focus returning to the claim heading; (6) a version conflict keeps values and shows **Refresh claim**; (7) `?` opens shortcuts, Esc closes. A real-browser and screen-reader pass is recommended.

## Assumptions and trade-offs

- The mock service is in-memory, so decisions and newly registered claims reset on reload; the demo stays front-end-only.
- At 120 claims, filtering, sorting, and pagination are client-side with no virtualisation.
- Login uses one env admin and a signed (not encrypted) cookie; no directory or roles exist.
- `/` is the dashboard and `/queue` is the claims queue; the notice banner and all "Simulated" badges were removed, and the header reads "Super Admin" (user requests).
- `cacheComponents`/`partialPrefetching` were removed; the §21.6 React Profiler check was not run.

## What I would build next

- Real backend with PostgreSQL, server-side pagination, and API routes.
- Hash-chained audit; real auth with hashing, RBAC, and reviewer identity.
- Document storage and viewing; multi-tenant isolation; audit exports.
- Observability, configurable routing rules, and E2E/visual tests.
- Virtualisation and saved views if not yet shipped.

## Known limitations

- Reloading resets simulated decisions and audit entries; there is no backend, OCR, fraud detection, or document viewer.
- Single admin login with no reviewer switching or permissions.
- Docker image build was not verified here because Docker is not installed.
- `/reports` recomputes aggregates client-side from the full in-memory dataset.
