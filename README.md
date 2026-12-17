# ClaimRoute

Claims triage and review workspace. `AGENT.md` is the single source of truth for the build; setup choices and deviations are recorded in [`docs/DECISIONS.md`](docs/DECISIONS.md).

> Status: core app (login, dashboard, queue, claim detail, decisions, assistant, shortcuts, reports) and the Vitest suite are built. Docker/README finalization, P4 advanced, and P5 backlog are next.

## Run locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. You will be redirected to `/login`.

Demo admin credentials come from `.env.local` (not committed):

```bash
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin
AUTH_SECRET=replace-with-a-long-random-string
```

Use `admin` / `admin` locally. After signing in you land on the protected `/dashboard` overview; the queue will live at `/`.

## Scripts

| Command              | Purpose                        |
| -------------------- | ------------------------------ |
| `npm run dev`        | Start the Next.js dev server   |
| `npm run build`      | Production build               |
| `npm start`          | Start the production server    |
| `npm run lint`       | ESLint                         |
| `npm run typecheck`  | TypeScript (`tsc --noEmit`)    |
| `npm test`           | Vitest run (unit + components) |
| `npm run test:watch` | Vitest watch mode              |
| `npm run format`     | Format with Prettier           |

E2E tooling (Playwright) is not set up; it is listed as a next step.

## Stack

- Next.js 16.5.3 (App Router) with React 19 and TypeScript (strict)
- Tailwind CSS v4 with shadcn/ui components (Base UI preset) and lucide-react
- TanStack Query v5 for server state, TanStack Table v8 for tables
- zod v3, react-hook-form, date-fns, sonner, Faker (seeded data generation)

State libraries other than TanStack Query (including Zustand) are not used, per `AGENT.md`.

## Git workflow

- `main` is the integration branch. Do not commit or push directly to `main`.
- Each piece of work happens on a feature branch (for example `feat/project-setup`).
- Feature branches are merged into `main` before the next feature branch is started.

## Data notice

All claims, people, policies, and amounts in this project are fictional and simulated.

## Testing

```bash
npm test               # Vitest run (unit, service, and component tests)
npm run test:watch     # Vitest watch mode
npm run typecheck      # tsc --noEmit
npm run lint           # ESLint
npm run build          # production build
```

Tests live under `tests/` and import through the `@/` alias. Component tests run in jsdom with Testing Library and use the real mock claim service with zero latency.

- **Covered:** domain rules (flags, routing, lifecycle, decisions, audit, selectors, URL state, pagination, scoring, assistant, reports), seed and fixture invariants, mock service behaviour, optimistic decision updates with rollback on error, queue search/pagination/empty-state integration with URL sync, decision dialog validation and `VERSION_CONFLICT` handling, keyboard shortcuts, review assistant streaming/reduced motion, and pagination controls.
- **Not covered:** full browser E2E flows (no Playwright suite), visual regression, and optional P4/P5 extensions if/when they are added.

## Keyboard walkthrough

Manual accessibility checklist (automated tests cover shortcut handling, query filtering, and pagination; run the browser pass before shipping UI changes):

1. Load `/` after signing in. Press `Tab` from the top of the page: the first focusable control is **Skip to main content**, which moves focus to `<main>`.
2. On the queue, `Tab` through Search claims, Status, Queue, Type, Flag, Sort by, and the direction toggle. Open each multi-select with `Enter` or `Space`, move with arrow keys, toggle with `Space`/`Enter`, and close with `Esc`.
3. Press `/` from the page body: focus jumps to the search input (shortcuts are ignored while typing in a field). Type a claim ID and confirm the results count updates and the URL updates after the debounce.
4. Press `Esc` or `Tab` out of the search, then use `j` and `k` to move focus forward/back through claim row links (clamped at the first and last row). Press `Enter` on a focused row to open `/claims/[id]`.
5. On the claim detail page, use `Tab` to reach the action buttons (for example **Request information** or **Approve claim**), open the dialog with `Enter`/`Space`, complete the fields, and submit. Validation errors appear on the field and are announced; `Esc` closes the dialog without saving.
6. Trigger a version conflict (or use a stale tab): the dialog stays open with the conflict message and **Refresh claim** button, and typing is preserved. Cancel and confirm focus returns sensibly.
7. After a successful decision the dialog closes, a toast announces the result, and focus moves to the claim heading. Follow the **Queue** breadcrumb back to `/` (native link, keyboard operable).
8. Press `?` anywhere outside a form field to open the shortcuts dialog; read the key list and close with `Esc` or **Close**.
