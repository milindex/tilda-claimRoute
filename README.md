# ClaimRoute

Claims triage and review workspace. `AGENT.md` is the single source of truth for the build; setup choices and deviations are recorded in [`docs/DECISIONS.md`](docs/DECISIONS.md).

> Status: login, protected dashboard, claims queue (`/`), claim detail with decisions (`/claims/[id]`), design tokens, priority score, review assistant, shortcuts, and optimistic decisions are built. Reports/pagination (P3), tests, Docker, P4, and P5 are next.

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

| Command             | Purpose                      |
| ------------------- | ---------------------------- |
| `npm run dev`       | Start the Next.js dev server |
| `npm run build`     | Production build             |
| `npm start`         | Start the production server  |
| `npm run lint`      | ESLint                       |
| `npm run typecheck` | TypeScript (`tsc --noEmit`)  |
| `npm run format`    | Format with Prettier         |

Test tooling and E2E are intentionally not set up at this stage.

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
