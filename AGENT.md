# ClaimRoute: Implementation Spec for AI Coding Agent

Version 1.0. Target build time: 3 to 4 hours of agent work plus human review.

This document is the single source of truth. If something is not specified here, choose the simplest option that satisfies the brief, record the choice in `docs/DECISIONS.md`, and continue. Do not add features, dependencies, or screens that are not listed here without asking.

---

## 0. Rules for the agent

1. Work in the order given in Section 14. Do not start a later step until the earlier step's checkpoint passes.
2. TypeScript strict mode is on. No `any`. No `@ts-ignore`. Use `unknown` and narrow.
3. Business logic lives in `src/domain/` as pure functions. Components never contain routing, disposition, or audit logic.
4. Components never import from `src/data/` directly. They use `src/services/claimService.ts` only.
5. Every piece of visible data is labelled as simulated. The label text is defined in Section 9.
6. Do not add a real backend, database, authentication, Redux, or any state library other than TanStack Query.
7. Do not use `localStorage` or `sessionStorage` for application state. State lives in the service (in memory) and in URL query parameters.
8. Do not use color as the only carrier of meaning. Every status, severity, and flag has a text label and an icon.
9. All commands below run from the repository root.
10. When a rule in this spec conflicts with a general best practice, follow this spec and note the conflict in `docs/DECISIONS.md`.

---

## 1. Product summary

**Name:** ClaimRoute

**One-line description:** A triage and review workspace where a claims adjuster works through a queue of insurance claims, understands why each claim was routed and flagged, records a decision, and leaves an audit trail.

**Primary user:** Claims adjuster at a general insurer, handling auto and property claims. Works a daily queue. Needs speed, clear reasons, and a record of every decision.

**Problem solved:** Incoming claims need to be sorted by complexity and risk so simple claims are fast-tracked and risky ones get specialist attention. Adjusters need to see why a claim was flagged and record a justified decision.

**Out of scope:** Real backend, authentication, multiple users, multiple tenants, real fraud detection, payment processing, document OCR, real document viewing, regulatory exports.

---

## 2. Tech stack (exact)

| Concern | Choice | Notes |
|---|---|---|
| Runtime | Node.js 22 LTS | Declared in `package.json` `engines` as `>=22` |
| Framework | Next.js (latest 15.x, App Router) | Created with `create-next-app` |
| UI library | React 19 (ships with Next.js 15) | |
| Language | TypeScript, strict | `"strict": true` in `tsconfig.json` |
| Styling | Tailwind CSS (version installed by `create-next-app`) | Do not hand-write global CSS beyond `globals.css` basics |
| Components | shadcn/ui: Button, Badge, Input, Select, Table, Sheet, Dialog, Tabs, Skeleton, Toast (Sonner), Textarea, Label | Install only these components |
| Icons | lucide-react | |
| Server state | @tanstack/react-query v5 | Used for all service calls from the client |
| Table | @tanstack/react-table v8 | Headless. Rendered with shadcn Table markup |
| Validation | zod v3 | Schemas for URL params and decision commands |
| Forms | react-hook-form + @hookform/resolvers | Used only in the decision form |
| Dates | date-fns | |
| Fake data | @faker-js/faker | Used only in `src/data/generate.ts`, never in components |
| Charts | none | Reports use CSS bars (Section 21.9); Recharts removed |
| Testing | vitest, @testing-library/react, @testing-library/user-event, @testing-library/jest-dom, jsdom | |
| Linting | ESLint (from create-next-app), Prettier | |
| Container | Docker, multi-stage | Section 13 |

**Do not install:** Redux, Zustand, MobX, Axios, Moment.js, Lodash, any UI kit other than shadcn/ui, any charting library, any backend framework.

---

## 3. Repository layout

```
claimroute/
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .gitignore
├── .env.example
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── vitest.setup.ts
├── next.config.ts
├── eslint.config.mjs
├── .prettierrc
├── README.md
├── docs/
│   └── DECISIONS.md
├── public/
│   └── favicon.ico
└── src/
    ├── app/
    │   ├── layout.tsx
    │   ├── globals.css
    │   ├── page.tsx                      # Queue workspace (route /)
    │   ├── not-found.tsx
    │   ├── error.tsx                     # Route-level error boundary
    │   └── claims/
    │       └── [id]/
    │           └── page.tsx              # Claim detail (route /claims/[id])
    ├── domain/
    │   ├── types.ts                      # All domain types and enums
    │   ├── constants.ts                  # Thresholds, labels, ordering
    │   ├── routing.ts                    # routeClaim(): queue + reasons
    │   ├── flags.ts                      # computeFlags(): list of flags
    │   ├── lifecycle.ts                  # Status transitions table + canTransition()
    │   ├── decisions.ts                  # applyDecision(): pure state change
    │   ├── audit.ts                      # createAuditEntry(), append-only helpers
    │   ├── selectors.ts                  # filterClaims(), sortClaims(), summarise()
    │   └── urlState.ts                   # zod schema + parse/serialise for queue URL
    ├── services/
    │   ├── claimService.ts               # ClaimService interface + factory
    │   ├── mockClaimService.ts           # In-memory implementation with latency and errors
    │   ├── serviceStore.ts               # Singleton holding the in-memory dataset
    │   └── errors.ts                     # ServiceError class and error codes
    ├── data/
    │   ├── generate.ts                   # Faker-based generators (seeded)
    │   ├── fixtures.ts                   # Hand-written demo claims (12 records)
    │   └── seed.ts                       # buildDataset(): fixtures + generated claims
    ├── features/
    │   ├── queue/
    │   │   ├── QueueWorkspace.tsx        # Container: data, URL state, layout
    │   │   ├── QueueToolbar.tsx          # Search, filters, sort
    │   │   ├── QueueTable.tsx            # Table view (md and up)
    │   │   ├── QueueCardList.tsx         # Card view (below md)
    │   │   ├── SummaryStrip.tsx          # Counts and reserve summary
    │   │   ├── useClaimsQuery.ts         # TanStack Query hook for list
    │   │   └── useQueueUrlState.ts       # Read/write filters to URL
    │   ├── claim-detail/
    │   │   ├── ClaimDetail.tsx           # Container for the detail page
    │   │   ├── ClaimHeader.tsx
    │   │   ├── FlagList.tsx
    │   │   ├── RoutingReasons.tsx
    │   │   ├── DocumentList.tsx
    │   │   ├── AmountPanel.tsx
    │   │   ├── DecisionPanel.tsx         # Action buttons and dialogs
    │   │   ├── DecisionForm.tsx          # react-hook-form for note, reason, amount
    │   │   ├── AuditTimeline.tsx
    │   │   ├── useClaimQuery.ts
    │   │   └── useDecisionMutation.ts
    │   └── shared/ (see below)
    └── components/
        ├── ui/                           # shadcn generated components (do not edit)
        └── shared/
            ├── StatusBadge.tsx
            ├── QueueBadge.tsx
            ├── SeverityBadge.tsx
            ├── FlagBadge.tsx
            ├── EmptyState.tsx
            ├── ErrorState.tsx
            ├── LoadingState.tsx
            ├── SimulatedNotice.tsx
            ├── MoneyText.tsx
            ├── RelativeTime.tsx
            └── SkipLink.tsx
    └── lib/
        ├── format.ts                     # Money, date, number formatting
        ├── cn.ts                         # shadcn class merge helper
        └── queryClient.ts                # TanStack QueryClient factory
tests/
├── domain/
│   ├── routing.test.ts
│   ├── flags.test.ts
│   ├── lifecycle.test.ts
│   ├── decisions.test.ts
│   ├── audit.test.ts
│   ├── selectors.test.ts
│   └── urlState.test.ts
├── services/
│   └── mockClaimService.test.ts
├── data/
│   └── seed.test.ts
└── features/
    ├── QueueWorkspace.test.tsx
    └── DecisionPanel.test.tsx
```

Rule: `tests/` mirrors `src/`. Test files import from `@/` path alias.

---

## 4. Configuration

### 4.1 `package.json` scripts (exact)

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start -p 3000",
    "lint": "next lint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "format": "prettier --write ."
  },
  "engines": { "node": ">=22" }
}
```

### 4.2 `tsconfig.json` requirements

- `"strict": true`
- `"noUncheckedIndexedAccess": true`
- `"noImplicitOverride": true`
- Path alias `"@/*": ["./src/*"]`
- `"include"` includes `next-env.d.ts`, `src/**/*`, `tests/**/*`

### 4.3 `vitest.config.ts`

- `environment: 'jsdom'`
- `setupFiles: ['./vitest.setup.ts']`
- `globals: false` (import `describe`, `it`, `expect` explicitly)
- Alias `@` resolves to `./src`
- Include `tests/**/*.test.ts` and `tests/**/*.test.tsx`

### 4.4 `vitest.setup.ts`

Imports `@testing-library/jest-dom/vitest` and nothing else.

### 4.5 `.prettierrc`

```json
{ "semi": true, "singleQuote": true, "trailingComma": "all", "printWidth": 100 }
```

### 4.6 `.env.example`

```
# Mock service behaviour (all optional)
MOCK_LATENCY_MIN_MS=300
MOCK_LATENCY_MAX_MS=900
MOCK_FAILURE_RATE=0.05
NEXT_PUBLIC_MOCK_FAILURE_RATE=0.05
```

Read these in `src/services/mockClaimService.ts` with defaults if undefined. `MOCK_FAILURE_RATE` applies to `decide` and `requestInfo` mutations only. List calls never fail randomly. The forced-error path (Section 8.4) is always available for the error-state demo.

---

## 5. Domain model

All types live in `src/domain/types.ts`. Use string literal unions, not TypeScript `enum`.

### 5.1 Enums

```ts
export const CLAIM_TYPES = ['AUTO', 'PROPERTY'] as const;
export type ClaimType = (typeof CLAIM_TYPES)[number];

export const QUEUES = ['FAST_TRACK', 'STANDARD', 'SPECIALIST_INJURY', 'INVESTIGATE'] as const;
export type Queue = (typeof QUEUES)[number];

export const CLAIM_STATUSES = [
  'OPEN',
  'IN_REVIEW',
  'INFO_REQUESTED',
  'APPROVED',
  'DENIED',
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const FLAG_CODES = [
  'DUPLICATE_SUSPECT',
  'EARLY_CLAIM',
  'AMOUNT_OUTLIER',
  'DOCUMENT_MISSING',
  'DOCUMENT_MISMATCH',
  'INJURY_INDICATED',
] as const;
export type FlagCode = (typeof FLAG_CODES)[number];

export const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const DOCUMENT_TYPES = [
  'PHOTOS',
  'POLICE_REPORT',
  'REPAIR_ESTIMATE',
  'INVOICE',
  'MEDICAL_NOTE',
  'SURVEYOR_REPORT',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DECISION_ACTIONS = ['START_REVIEW', 'REQUEST_INFO', 'RECEIVE_INFO', 'REROUTE', 'APPROVE', 'DENY', 'ADD_NOTE'] as const;
export type DecisionAction = (typeof DECISION_ACTIONS)[number];

export const DENIAL_REASONS = [
  'NOT_COVERED',
  'POLICY_LAPSED',
  'DUPLICATE',
  'INSUFFICIENT_EVIDENCE',
  'EXCLUSION_APPLIES',
] as const;
export type DenialReason = (typeof DENIAL_REASONS)[number];

export const AUDIT_ACTIONS = [
  'CLAIM_OPENED',
  'ROUTED',
  'REVIEW_STARTED',
  'INFO_REQUESTED',
  'INFO_RECEIVED',
  'REROUTED',
  'APPROVED',
  'DENIED',
  'NOTE_ADDED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
```

### 5.2 Interfaces

```ts
export interface Policy {
  id: string;             // format: POL-100000 to POL-199999
  holderName: string;
  productType: ClaimType;
  startDate: string;      // ISO date (YYYY-MM-DD)
  city: string;
  state: string;          // two-letter code
}

export interface Document {
  id: string;             // format: DOC-{claimNumber}-{nn}
  type: DocumentType;
  label: string;          // e.g. "Front bumper photos"
  addedAt: string;        // ISO datetime
  extractedIncidentDate: string | null;  // ISO date; null if not extractable
}

export interface Claim {
  id: string;             // format: CLM-2026-0001 (sequence, 4 digits)
  policyId: string;
  claimantName: string;   // copied from policy for convenience
  type: ClaimType;
  incidentDate: string;   // ISO date
  reportedAt: string;     // ISO datetime, always >= incidentDate
  description: string;    // 1 to 3 sentences, plain text
  claimedAmount: number;  // USD, integer dollars
  injuryIndicated: boolean;
  documents: Document[];
  status: ClaimStatus;
  queue: Queue;           // current queue assignment
  reserveAmount: number;  // USD, see Section 5.4
  approvedAmount: number | null;
  denialReason: DenialReason | null;
  flags: Flag[];          // computed, stored for display
  routingReasons: string[]; // human-readable reasons from routing rules
  version: number;        // starts at 1, increments on each successful write
  isSimulatedFixture: boolean; // true for the 12 hand-written demo claims
  updatedAt: string;      // ISO datetime
}

export interface Flag {
  code: FlagCode;
  severity: Severity;
  label: string;          // short human label, e.g. "Early claim"
  detail: string;         // one sentence explaining why it was raised
}

export interface AuditEntry {
  id: string;             // format: AUD-000001, sequential per dataset
  claimId: string;
  sequence: number;       // per-claim, starts at 1
  action: AuditAction;
  at: string;             // ISO datetime
  actor: string;          // always 'Reviewer (simulated)' in this build
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus | null;
  fromQueue: Queue | null;
  toQueue: Queue | null;
  note: string | null;
  denialReason: DenialReason | null;
  approvedAmount: number | null;
}

export interface Decision {
  action: DecisionAction;
  claimId: string;
  expectedVersion: number;      // optimistic concurrency token
  note?: string;                // required for REQUEST_INFO, DENY, REROUTE; min 10 chars
  denialReason?: DenialReason;  // required for DENY
  approvedAmount?: number;      // required for APPROVE; must be > 0 and <= claimedAmount
  newQueue?: Queue;             // required for REROUTE; must differ from current queue
}
```

### 5.3 Data scale

| Entity | Count |
|---|---|
| Claims | 120 total: 12 fixtures + 108 generated |
| Policies | 90 generated, shared across claims (some policies have 2 claims) |
| Documents | 0 to 3 per claim |
| Audit entries | Generated from each claim's history: 1 to 6 entries per claim |

Claim type split: 60% AUTO, 40% PROPERTY across all 120 claims.

Status split for generated claims: 45% OPEN, 20% IN_REVIEW, 10% INFO_REQUESTED, 15% APPROVED, 10% DENIED. Fixtures cover all statuses at least once.

### 5.4 Reserve rules

- Status `OPEN`, `IN_REVIEW`, `INFO_REQUESTED`: `reserveAmount = claimedAmount`
- Status `APPROVED`: `reserveAmount = approvedAmount`
- Status `DENIED`: `reserveAmount = 0`
- `approvedAmount` is `null` unless status is `APPROVED`.
- `denialReason` is `null` unless status is `DENIED`.

These are enforced in `applyDecision()` and in the seed builder. Add a unit test that asserts this invariant over the full seeded dataset.

### 5.5 Constants (`src/domain/constants.ts`)

```ts
export const AMOUNT_RANGE: Record<ClaimType, { min: number; max: number; median: number }> = {
  AUTO:     { min: 300,  max: 25000,  median: 4000 },
  PROPERTY: { min: 500,  max: 120000, median: 15000 },
};

export const OUTLIER_MULTIPLIER = 3;          // amount > 3 * median triggers AMOUNT_OUTLIER
export const EARLY_CLAIM_DAYS = 30;           // reported within 30 days of policy start
export const DUPLICATE_WINDOW_DAYS = 3;       // same policy, incident within 3 days
export const FAST_TRACK_MAX_AMOUNT = 1500;    // amount at or below this can fast-track
export const SPECIALIST_AMOUNT_MIN = 20000;   // reserved for specialist when no injury (see routing)
export const DOCUMENT_REQUIREMENT_MIN_AMOUNT = 2000; // above this, at least one document required
export const DENIAL_NOTE_MIN_LENGTH = 10;
export const NOTE_MIN_LENGTH = 10;
export const SEARCH_DEBOUNCE_MS = 250;
export const DEFAULT_SORT = { field: 'age', direction: 'asc' } as const; // oldest first
```

Labels, all in one map for reuse:

```ts
export const QUEUE_LABELS: Record<Queue, string> = {
  FAST_TRACK: 'Fast track',
  STANDARD: 'Standard',
  SPECIALIST_INJURY: 'Injury specialist',
  INVESTIGATE: 'Investigation review',
};

export const STATUS_LABELS: Record<ClaimStatus, string> = {
  OPEN: 'Open',
  IN_REVIEW: 'In review',
  INFO_REQUESTED: 'Info requested',
  APPROVED: 'Approved',
  DENIED: 'Denied',
};

export const DENIAL_REASON_LABELS: Record<DenialReason, string> = {
  NOT_COVERED: 'Not covered by policy',
  POLICY_LAPSED: 'Policy lapsed at incident date',
  DUPLICATE: 'Duplicate of another claim',
  INSUFFICIENT_EVIDENCE: 'Insufficient evidence',
  EXCLUSION_APPLIES: 'Policy exclusion applies',
};
```

---

## 6. Business rules (pure functions)

Every rule below must have a unit test. Rule numbers are used in test names.

### 6.1 Flags: `computeFlags(claim, context) => Flag[]`

`context` contains: `policyStartDate: string`, `otherOpenClaims: Claim[]` (other claims on the same policy with status not APPROVED or DENIED), `medianAmountForType: number` (from AMOUNT_RANGE).

Flag rules, evaluated in this order. A flag is added only if its condition is true.

| Rule | Code | Severity | Condition | Label | Detail template |
|---|---|---|---|---|---|
| F1 | DUPLICATE_SUSPECT | HIGH | Some `otherOpenClaims` has `incidentDate` within `DUPLICATE_WINDOW_DAYS` of this claim's `incidentDate` | Possible duplicate | "Another open claim on this policy has an incident date within 3 days." |
| F2 | EARLY_CLAIM | MEDIUM | Days between `policyStartDate` and `reportedAt` is less than `EARLY_CLAIM_DAYS` | Early claim | "Reported {n} days after the policy started." |
| F3 | AMOUNT_OUTLIER | MEDIUM | `claimedAmount > OUTLIER_MULTIPLIER * medianAmountForType` | Unusually high amount | "Claimed {amount} is more than 3 times the typical {type} claim." |
| F4 | DOCUMENT_MISSING | MEDIUM | `claimedAmount >= DOCUMENT_REQUIREMENT_MIN_AMOUNT` and `documents.length === 0` | No documents attached | "Claims of this size need at least one supporting document." |
| F5 | DOCUMENT_MISMATCH | HIGH | Any document has `extractedIncidentDate !== null` and it differs from `incidentDate` | Document date mismatch | "A supporting document shows a different incident date." |
| F6 | INJURY_INDICATED | HIGH | `injuryIndicated === true` | Injury reported | "The claim states that someone was injured." |

Flags are sorted by severity (HIGH, MEDIUM, LOW), then by code order in `FLAG_CODES`.

Flag wording rule: never use "fraud" in any flag label or detail. Use "possible duplicate", "review needed", or the wording above.

### 6.2 Routing: `routeClaim(claim, flags) => { queue: Queue; reasons: string[] }`

Rules are evaluated in order. The first matching rule decides the queue. Every rule that is true adds its reason, so `reasons` may list several.

1. **INVESTIGATE**: any flag with code `DUPLICATE_SUSPECT` is present, OR both `EARLY_CLAIM` and `AMOUNT_OUTLIER` are present.
   - Reasons: one reason per contributing flag, e.g. "Possible duplicate of an open claim on this policy."
2. **SPECIALIST_INJURY**: `INJURY_INDICATED` flag is present.
   - Reason: "Injury reported; routed to injury specialist."
3. **STANDARD**: `claimedAmount > FAST_TRACK_MAX_AMOUNT` OR any flag is present (of any kind not covered by rules 1 or 2).
   - Reasons: "Amount above fast-track limit of $1,500." if applicable; "Flagged for standard review: {flag label}." for each other flag.
4. **FAST_TRACK**: none of the above. Reason: "Low amount, no flags."

Rule test cases that must exist:
- Claim with duplicate flag routes to INVESTIGATE even if injury flag is present.
- Claim with injury and no duplicate routes to SPECIALIST_INJURY.
- Claim with EARLY_CLAIM only and amount 800 routes to STANDARD.
- Claim with no flags and amount 1200 routes to FAST_TRACK.
- Claim with no flags and amount 1500 routes to FAST_TRACK (boundary, inclusive).
- Claim with no flags and amount 1501 routes to STANDARD (boundary).

### 6.3 Lifecycle: allowed transitions

Defined as a table in `src/domain/lifecycle.ts`:

| From status | Action | To status | Queue change | Preconditions |
|---|---|---|---|---|
| OPEN | START_REVIEW | IN_REVIEW | none | none |
| IN_REVIEW | REQUEST_INFO | INFO_REQUESTED | none | note length >= 10 |
| INFO_REQUESTED | RECEIVE_INFO | IN_REVIEW | none | none |
| IN_REVIEW | REROUTE | OPEN | set to `newQueue` | `newQueue` present and different from current queue; note length >= 10 |
| IN_REVIEW | APPROVE | APPROVED | none | `approvedAmount` > 0 and <= `claimedAmount` |
| IN_REVIEW | DENY | DENIED | none | `denialReason` present; note length >= 10 |
| any non-terminal | ADD_NOTE | unchanged | none | note length >= 10; version increments; audit `NOTE_ADDED` |

All other combinations are rejected with `ServiceError` code `INVALID_TRANSITION`.

Terminal statuses: APPROVED and DENIED. No actions allowed from them.

Export:

```ts
export function allowedActions(status: ClaimStatus): DecisionAction[];
export function canTransition(status: ClaimStatus, action: DecisionAction): boolean;
export function nextStatus(status: ClaimStatus, action: DecisionAction): ClaimStatus;
```

### 6.4 Decision application: `applyDecision(claim, decision, now) => { claim: Claim; entries: AuditEntry[] }`

Pure. Does not mutate the input. Steps:

1. Check `decision.expectedVersion === claim.version`. If not, throw `ServiceError('VERSION_CONFLICT')`.
2. Check `canTransition`. If not, throw `ServiceError('INVALID_TRANSITION')`.
3. Validate preconditions from 6.3. Throw `ServiceError('VALIDATION_FAILED', message)` on failure.
4. Build the new claim:
   - `status = nextStatus(...)`
   - If action is REROUTE: `queue = newQueue`
   - If action is APPROVE: `approvedAmount = decision.approvedAmount`, `reserveAmount = approvedAmount`
   - If action is DENY: `denialReason = decision.denialReason`, `reserveAmount = 0`
   - `version = claim.version + 1`
   - `updatedAt = now`
5. Build audit entries (Section 6.5). Usually one entry; a note-carrying action creates one entry with the note. Never create zero entries.
6. Return the new claim and entries.

### 6.5 Audit: `createAuditEntry(...)`

- Entry action mapping:
  - START_REVIEW → `REVIEW_STARTED`
  - REQUEST_INFO → `INFO_REQUESTED`
  - RECEIVE_INFO → `INFO_RECEIVED`
  - REROUTE → `REROUTED`
  - APPROVE → `APPROVED`
  - DENY → `DENIED`
- Note-only action: `NOTE_ADDED`. This is a separate action in the decision panel (Section 10.4), not part of the lifecycle table. It does not change status or version.
- `sequence` = previous max sequence for this claim + 1.
- `id` = `AUD-` plus a global counter padded to 6 digits.
- Audit store is append-only. Expose only `appendEntries(entries)` and `listEntries(claimId)`. Never expose update or delete.
- Test: appending does not mutate existing entries (deep-freeze in test and assert no throw; or compare snapshots).

### 6.6 Selectors (`src/domain/selectors.ts`)

```ts
export function filterClaims(claims: Claim[], filters: QueueFilters): Claim[];
export function sortClaims(claims: Claim[], sort: SortState, now: Date): Claim[];
export function summarise(claims: Claim[]): QueueSummary;
```

`QueueFilters`:
- `q: string` — case-insensitive match against `id`, `claimantName`, `policyId`, `description`. Trim whitespace. Empty string means no filter.
- `status: ClaimStatus[]` — empty means all
- `queue: Queue[]` — empty means all
- `type: ClaimType[]` — empty means all
- `flag: FlagCode[]` — claim matches if it has ANY selected flag. Empty means all.

`SortState`:
- `field: 'age' | 'amount' | 'priority' | 'updated'`
- `direction: 'asc' | 'desc'`

Sort definitions:
- `age`: days since `reportedAt`. Ascending = oldest first.
- `amount`: `claimedAmount`.
- `priority`: a numeric score computed by `priorityScore()` in Section 21.7, which supersedes the earlier definition. Higher score = higher priority. Ascending means highest priority first. Document this direction in the UI label ("Highest priority first").
- `updated`: `updatedAt`.

Ties broken by `id` ascending, always.

`QueueSummary`:
```ts
interface QueueSummary {
  total: number;
  byQueue: Record<Queue, number>;
  byStatus: Record<ClaimStatus, number>;
  openReserve: number;        // sum of reserveAmount where status is OPEN, IN_REVIEW, or INFO_REQUESTED
  oldestOpenAgeDays: number | null;
}
```

### 6.7 URL state (`src/domain/urlState.ts`)

Query parameter names and types (zod schema):

| Param | Format | Default |
|---|---|---|
| `q` | string, max 80 chars | empty |
| `status` | comma-separated ClaimStatus values | empty (all) |
| `queue` | comma-separated Queue values | empty (all) |
| `type` | comma-separated ClaimType values | empty (all) |
| `flag` | comma-separated FlagCode values | empty (all) |
| `sort` | one of `age`, `amount`, `priority`, `updated` | `age` |
| `dir` | `asc` or `desc` | `asc` |

Rules:
- Unknown values are dropped silently. Invalid `sort` or `dir` falls back to defaults.
- Parse must never throw. Use `safeParse`.
- Serialise omits parameters that equal their defaults, so the default queue URL is `/`.
- Changing any filter resets `page` to 1. Pagination is client-side (Section 21.5).

---

## 7. Data layer

### 7.1 Seeded generation (`src/data/generate.ts`)

- Import `{ faker }` from `@faker-js/faker`.
- Call `faker.seed(20260101)` once at the start of `buildDataset()`. Never call it anywhere else.
- Use `faker.person.fullName()` for claimant names.
- Use `faker.location.city()` and `faker.location.state({ abbreviated: true })` for addresses.
- Use `faker.date.between({ from, to })` for dates within a fixed window:
  - Policy start: 2023-01-01 to 2026-06-30
  - Incident: policy start + random 0 to 900 days, but not after 2026-12-01
  - Reported: incident date + 0 to 14 days, not after 2026-12-17
- Amounts: `faker.number.int({ min, max })` within `AMOUNT_RANGE` for the type. Skew the distribution: 70% of values drawn from `[min, median * 1.5]`, 30% from `[median * 1.5, max]`. Round to nearest 10 dollars.
- Policy IDs: `POL-` plus `faker.number.int({ min: 100000, max: 199999 })`. Ensure uniqueness; regenerate on collision.
- Claim IDs: `CLM-2026-` plus 4-digit sequence starting at `0001`. Fixtures take the first 12 numbers (0001 to 0012). Generated claims continue from 0013.
- Description generation: do NOT use `faker.lorem` for descriptions. Use a hand-written template bank (Section 7.3).
- Document generation: pick 0 to 3 documents. Types chosen from the type's allowed list (Section 7.4). `extractedIncidentDate` is `null` for 90% of documents and equals the claim incident date for 95% of the non-null ones.
- Injury: `injuryIndicated = true` for 8% of AUTO claims and 0% of PROPERTY claims.
- Duplicate scenarios: for 5% of generated claims, duplicate an existing policy and set an incident date within 2 days of another claim on that policy. This produces realistic DUPLICATE_SUSPECT flags.

### 7.2 Fixtures (`src/data/fixtures.ts`)

Exactly 12 hand-written claims. Each has `isSimulatedFixture: true`. Requirements:

| # | Claim ID | Type | Scenario | Target queue | Status | Key flags |
|---|---|---|---|---|---|---|
| 1 | CLM-2026-0001 | AUTO | Rear-end collision, minor bumper damage, $1,180 | FAST_TRACK | OPEN | none |
| 2 | CLM-2026-0002 | AUTO | Rear-end collision with whiplash reported, $6,400 | SPECIALIST_INJURY | IN_REVIEW | INJURY_INDICATED |
| 3 | CLM-2026-0003 | PROPERTY | Water damage from burst pipe in kitchen, $8,900 | STANDARD | INFO_REQUESTED | none (routed by amount rule) |
| 4 | CLM-2026-0004 | PROPERTY | Storm damage to roof, $52,000 | STANDARD | IN_REVIEW | AMOUNT_OUTLIER |
| 5 | CLM-2026-0005 | AUTO | Windscreen crack, $420 | FAST_TRACK | APPROVED | none (approvedAmount 420) |
| 6 | CLM-2026-0006 | AUTO | Second claim on same policy, incident 2 days after CLM-0007 | INVESTIGATE | OPEN | DUPLICATE_SUSPECT |
| 7 | CLM-2026-0007 | AUTO | Original claim for the same policy as 0006 | STANDARD | IN_REVIEW | none (the other claim is open) |
| 8 | CLM-2026-0008 | PROPERTY | Theft from unlocked car parked on street, $2,300, no documents | STANDARD | OPEN | DOCUMENT_MISSING |
| 9 | CLM-2026-0009 | AUTO | Claim filed 12 days after policy start, $19,500 | INVESTIGATE | OPEN | EARLY_CLAIM, AMOUNT_OUTLIER |
| 10 | CLM-2026-0010 | PROPERTY | Fire damage to garage, $36,000, document date mismatch | STANDARD | IN_REVIEW | DOCUMENT_MISMATCH |
| 11 | CLM-2026-0011 | AUTO | Hit-and-run in car park, $3,250 | STANDARD | DENIED | none (denialReason POLICY_LAPSED) |
| 12 | CLM-2026-0012 | AUTO | Side-swipe, $980, reported same day | FAST_TRACK | OPEN | none |

Fixture 3 flags: none. Its routing reason is the amount rule.

Each fixture must include: at least one document with a realistic `label`, a `description` of 1 to 3 sentences written by hand, correct `reserveAmount` per 5.4, and a hand-written audit history consistent with its status. The audit history must match the status path: OPEN claims have one `CLAIM_OPENED` and possibly `ROUTED`; IN_REVIEW has `REVIEW_STARTED`; etc.

Fixture numbers (claimed amounts, dates, descriptions) are final once written. Do not regenerate them with Faker.

### 7.3 Description template bank

Used only for generated claims. Create `src/data/descriptionBank.ts` with:

- 8 AUTO templates, e.g. `"Rear-end collision at {intersection} while stopped in traffic. Insured vehicle sustained damage to the rear bumper."`
- 8 PROPERTY templates, e.g. `"Water damage to {room} following a supply-line failure. Repairs to flooring and drywall required."`
- Placeholders filled from a small fixed list: intersections (10), rooms (8). Do not use Faker for these.

Template selection is seeded through the same Faker seed.

### 7.4 Document types allowed per claim type

- AUTO: `PHOTOS`, `POLICE_REPORT`, `REPAIR_ESTIMATE`, `INVOICE`, `MEDICAL_NOTE` (only if `injuryIndicated`)
- PROPERTY: `PHOTOS`, `REPAIR_ESTIMATE`, `INVOICE`, `SURVEYOR_REPORT`

### 7.5 Seed builder (`src/data/seed.ts`)

```ts
export function buildDataset(): {
  policies: Policy[];
  claims: Claim[];
  audit: AuditEntry[];
};
```

Must:
1. Build fixtures and generated claims.
2. For each claim, compute flags via `computeFlags` and route via `routeClaim`. Store results on the claim.
3. Verify routing matches fixture target queue. For fixtures, throw in dev if mismatch (this is a development assertion, and a test covers it).
4. Build audit history per claim by replaying its status path through `applyDecision` from an initial OPEN state. Replays must produce entries consistent with the final status.
5. Assign `version` equal to the number of audit entries that changed state plus 1. Simpler rule: `version = 1 + count of non-note audit entries`.
6. Enforce reserve invariant (5.4). Throw if violated.
7. Return sorted by `claims` ID ascending.

### 7.6 Service store (`src/services/serviceStore.ts`)

- Holds `{ policies, claims, audit }` in a module-level variable, created lazily from `buildDataset()`.
- Exposes `getStore()`, `resetStore()` (used by tests only), `setStore(store)` (tests only).
- Only `mockClaimService.ts` may import this module.

---

## 8. Service layer

### 8.1 Interface (`src/services/claimService.ts`)

```ts
export interface ClaimService {
  listClaims(): Promise<ClaimListItem[]>;        // returns all claims, no server-side filters
  getClaim(id: string): Promise<ClaimDetail>;    // throws ServiceError NOT_FOUND
  getAudit(claimId: string): Promise<AuditEntry[]>;
  submitDecision(decision: Decision): Promise<{ claim: ClaimDetail; entry: AuditEntry[] }>;
}

export interface ClaimListItem {
  id: string;
  claimantName: string;
  policyId: string;
  type: ClaimType;
  status: ClaimStatus;
  queue: Queue;
  claimedAmount: number;
  reserveAmount: number;
  reportedAt: string;
  updatedAt: string;
  flags: Flag[];
  version: number;
  injuryIndicated: boolean;
  isSimulatedFixture: boolean;
}

export interface ClaimDetail extends ClaimListItem {
  incidentDate: string;
  description: string;
  documents: Document[];
  approvedAmount: number | null;
  denialReason: DenialReason | null;
  routingReasons: string[];
  policyStartDate: string;
  city: string;
  state: string;
}

export function createClaimService(): ClaimService;
```

Filtering and sorting happen in the client (`selectors.ts`). The service returns the full list. This is a deliberate choice, recorded in `docs/DECISIONS.md`, because it keeps the mock simple and shows the client owns view logic.

### 8.2 Mock implementation (`src/services/mockClaimService.ts`)

- Latency: each call waits `random(MOCK_LATENCY_MIN_MS, MOCK_LATENCY_MAX_MS)` ms using `setTimeout` wrapped in a promise. Default 300 to 900 ms.
- Latency applies to all four methods.
- `submitDecision` flow:
  1. Wait latency.
  2. Random failure check: with probability `MOCK_FAILURE_RATE` throw `ServiceError('UNAVAILABLE', 'Simulated service outage. Please retry.')`. Skip this check when `NODE_ENV === 'test'`.
  3. Load claim from store. If not found, throw `NOT_FOUND`.
  4. Call `applyDecision`. It may throw `VERSION_CONFLICT`, `INVALID_TRANSITION`, or `VALIDATION_FAILED`.
  5. Replace claim in store with new claim. Append audit entries.
  6. Return updated claim detail and the new entries.
- `listClaims` never fails randomly.
- Each method returns deep copies so UI mutations cannot affect the store.

### 8.3 Errors (`src/services/errors.ts`)

```ts
export const SERVICE_ERROR_CODES = [
  'NOT_FOUND',
  'VERSION_CONFLICT',
  'INVALID_TRANSITION',
  'VALIDATION_FAILED',
  'UNAVAILABLE',
] as const;

export class ServiceError extends Error {
  readonly code: (typeof SERVICE_ERROR_CODES)[number];
  constructor(code: ServiceError['code'], message: string) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
  }
}
```

User-facing messages map from codes in `src/lib/format.ts`:
- `NOT_FOUND`: "This claim could not be found."
- `VERSION_CONFLICT`: "This claim was updated by someone else. Refresh to see the latest version."
- `INVALID_TRANSITION`: "This action is not available for the claim's current status."
- `VALIDATION_FAILED`: the error's own message (safe, written by us).
- `UNAVAILABLE`: "The service is temporarily unavailable. Try again."

### 8.4 Forced error for demo

- Route `/claims/[id]` accepts `?simulate=error` in development only. When present, `getClaim` throws `UNAVAILABLE` on the first call so the error state renders with a Retry button.
- Implement by reading `searchParams` in the page server component and passing a boolean prop. Do not expose this in production builds: guard with `process.env.NODE_ENV !== 'production'`.

---

## 9. Simulated data labelling

- A `SimulatedNotice` component renders a small banner on every page: "Simulated data for demonstration. No real claims, people, or policies are shown."
- Each claim card and table row shows a small "Simulated" badge. Every claim is simulated.
- The footer text in `layout.tsx` repeats: "All data is fictional."
- Claimant names come from Faker and fixtures. No real person may be named in any fixture.

---

## 10. Pages and UI specification

### 10.1 Global layout (`src/app/layout.tsx`)

- `<html lang="en">`
- Skip link as first focusable element: "Skip to main content", targets `#main`.
- Header: product name "ClaimRoute" (left), subtitle "Claims triage workspace" in muted text, reviewer label "Reviewer (simulated)" (right).
- `SimulatedNotice` directly below header.
- `<main id="main" tabIndex={-1}>` wraps page content.
- Providers: TanStack `QueryClientProvider`, Sonner `Toaster` (position: bottom-right, `richColors`).
- Max content width 1280px, horizontal padding 16px on mobile, 24px on md and up.

### 10.2 Queue workspace (`/`)

Layout top to bottom:
1. Page heading: `<h1>` "Claims queue".
2. `SummaryStrip`.
3. `QueueToolbar`.
4. Results count line: "Showing {n} of {total} claims" with `aria-live="polite"`.
5. `QueueTable` (md and up) or `QueueCardList` (below md). Only one renders; use Tailwind `hidden md:block` and `md:hidden`. Both are in DOM? No: render only one to avoid duplicate accessible content. Use a `useMediaQuery` hook with `matchMedia('(min-width: 768px)')`. Default to table on SSR and first render, then switch.

Initial load: show `LoadingState` with 6 skeleton rows.
Error: `ErrorState` with message and "Retry" button calling `refetch`.
Empty (no claims at all): `EmptyState` "No claims in the queue." (should not normally happen; test covers it).
Empty (filters match nothing): `EmptyState` "No claims match these filters." with "Clear filters" button.

#### 10.2.1 SummaryStrip

Four stat tiles in a row (2x2 below md):
1. Open claims: count of OPEN + IN_REVIEW + INFO_REQUESTED.
2. Open reserve: formatted USD from `summary.openReserve`.
3. Investigation review: count in INVESTIGATE queue.
4. Oldest open claim: "{n} days" or "None".

Each tile: label, big number, one-line caption. Use shadcn Card. No chart in the tiles.

Superseded by Section 21.3: the summary is a text line, with no chart.

#### 10.2.2 QueueToolbar

Controls, in order:
1. Search input: label "Search claims", placeholder "Claim ID, claimant, policy, or description", type `search`, debounced by `SEARCH_DEBOUNCE_MS`, clears with an X button (labelled "Clear search").
2. Status: multi-select (shadcn Select with checkboxes or a Popover with checkboxes). Options from `STATUS_LABELS`.
3. Queue: multi-select. Options from `QUEUE_LABELS`.
4. Type: multi-select. Options: Auto, Property.
5. Flag: multi-select. Options from flag labels.
6. Sort: Select with options "Oldest first (age)", "Highest amount", "Highest priority", "Recently updated". Direction toggle button with `aria-label` reflecting current direction.
7. "Clear filters" button, visible only when any filter is non-default.

All filter changes write to the URL via `useQueueUrlState` using `router.replace` with `scroll: false`. The table reads from URL, not local state.

Keyboard: every control reachable with Tab, all multi-selects operable with arrow keys and Space/Enter.

#### 10.2.3 QueueTable

Columns, in order:
1. Claim: claim ID as a link to `/claims/[id]`, with claimant name beneath in muted text. Link text must include the claim ID. Add `aria-label` to the row link: "Open claim CLM-2026-0002 for {claimantName}".
2. Type: text label.
3. Queue: `QueueBadge` (text + icon).
4. Status: `StatusBadge` (text + icon).
5. Flags: `FlagBadge` for each flag, max 2 visible, then "+{n} more" text. Badges include text labels.
6. Claimed: formatted USD, right aligned.
7. Reserve: formatted USD, right aligned.
8. Age: "{n} days". Sortable.

Sortable headers: use `<th aria-sort="ascending|descending|none">`. Clicking a sortable header updates the sort URL param. Sort via header click AND the toolbar Select must stay in sync.

Row hover state and focus ring visible. Table has `<caption className="sr-only">Claims in the review queue</caption>`.

#### 10.2.4 QueueCardList

- One card per claim. Card is a link to detail page with full card clickable area but text remains a proper link element.
- Card content: claim ID, claimant, queue badge, status badge, flags (all, wrapped), claimed amount, age.
- Use an `<ul>` with `<li>` per card.

### 10.3 Claim detail (`/claims/[id]`)

Route renders `ClaimDetail` server-side with the claim ID from params. Client fetch via `useClaimQuery` for the live data, using the server result as `initialData`.

Layout:
- Breadcrumb: "Queue / CLM-2026-0002". The "Queue" link goes back to `/` preserving the last query string via a stored return URL in the browser history. Simpler: link to `/` with no params. Choose the simpler option and note in DECISIONS.md.
- Two-column at lg and up: left column (claim header, description, documents, audit timeline); right column (amount panel, flags, routing reasons, decision panel). Stacked below lg in this order: header, amount, flags, routing, decision, description, documents, audit.

Components:

1. **ClaimHeader**: `<h1>` with claim ID. Claimant name, policy ID, claim type, incident date, reported date, status badge, queue badge, simulated badge.
2. **AmountPanel**: claimed amount, reserve amount, approved amount (if approved), reserve explanation sentence from status: e.g. "Reserve equals the claimed amount while the claim is open."
3. **FlagList**: each flag with severity badge, label, and detail sentence. If no flags: "No flags were raised for this claim."
4. **RoutingReasons**: current queue name and an ordered list of `routingReasons`. Caption: "Why this queue: rule-based routing, not a decision." (Plain text.)
5. **DocumentList**: each document with type label, label, added date. If none: "No documents attached." Mismatched document extracted date shown with text "Extracted incident date: {date} (differs from claim)."
6. **Description**: paragraph text.
7. **AuditTimeline**: entries newest first, each with action label, timestamp (`<time dateTime>`), from/to status, note, denial reason, approved amount. Ordered list `<ol>` with `aria-label="Decision history"`.
8. **DecisionPanel**: described in 10.4.

Loading state: skeletons in each section.
Error state (service failed): `ErrorState` with Retry.
Not found: render `not-found.tsx` with message "We could not find that claim." and link back to queue.

### 10.4 Decision panel

Available actions depend on status (from `allowedActions`). Always show "Add note" when status is not terminal? Not required; keep "Add note" available for any non-terminal status. Terminal status shows read-only message "This claim is closed. Decision: {status}."

Buttons (shown only if allowed):
- "Start review" (OPEN → IN_REVIEW). No dialog. Submits immediately.
- "Request information" (IN_REVIEW → INFO_REQUESTED). Dialog with note field.
- "Mark information received" (INFO_REQUESTED → IN_REVIEW). Dialog with optional note.
- "Reroute" (IN_REVIEW → OPEN). Dialog with queue select (excluding current queue) and required note.
- "Approve" (IN_REVIEW → APPROVED). Dialog with approved amount (default = claimed amount) and optional note.
- "Deny" (IN_REVIEW → DENIED). Dialog with denial reason select and required note.
- "Add note" (any non-terminal status, no status change). Dialog with note field. Creates NOTE_ADDED audit entry through a service call? Note-only is not in the service interface. Decision: implement note-only as a `Decision` with a new action? Resolve: add `NOTE_ADDED` to `DECISION_ACTIONS`? That conflicts with 5.1. FINAL RULE: add `'ADD_NOTE'` to `DECISION_ACTIONS` and handle in `applyDecision` as: no status change, version increments, audit action `NOTE_ADDED`. Update 5.1 and 6.5 accordingly. Note min length 10. Status unchanged. `allowedActions` returns ADD_NOTE for every non-terminal status.

Dialogs use shadcn Dialog with:
- Title stating the action.
- Short description stating what changes.
- Form fields with `Label` and error messages linked via `aria-describedby`.
- Submit button text names the action ("Approve claim", "Deny claim"), not "Submit".
- Cancel button.
- Destructive style for Deny.

Form behaviour:
- Validation with zod and react-hook form, showing errors on blur and on submit.
- Submit disabled while pending.
- On success: close dialog, show Sonner toast "Decision recorded. Audit entry added." (action-specific wording allowed), invalidate claim and list queries, move focus to the claim heading (`h1`).
- On `VERSION_CONFLICT`: keep dialog open, show inline error with refresh button that refetches the claim.
- On other errors: keep dialog open, show inline error with user-facing message from Section 8.3, and keep the typed values.

### 10.5 States matrix (must all be implemented)

| Surface | Loading | Empty | Error |
|---|---|---|---|
| Queue list | 6 skeleton rows / cards | "No claims match these filters." + Clear filters | ErrorState + Retry |
| Summary strip | Skeleton tiles | Shows zeros | Hidden if list errors |
| Claim detail | Skeleton sections | Not applicable | ErrorState + Retry; not-found page |
| Audit timeline | Skeleton lines | "No decisions recorded yet." | Inline error text with Retry |
| Documents | Skeleton | "No documents attached." | Inline error text |
| Decision submit | Button shows spinner and "Saving..." | Not applicable | Inline error in dialog |

### 10.6 Copy and tone

- Plain English. No jargon beyond insurance basics.
- Never say "fraud", "guilty", "suspicious person", or similar. Use "possible duplicate", "review needed", "flagged for review".
- Buttons are verbs: "Approve claim", "Deny claim", "Request information".
- Dates shown as "17 Dec 2026" (day month year, en-GB format) to avoid US/UK ambiguity. Times shown as "14:30" (24-hour).
- Money: `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })`.

---

## 11. Accessibility requirements

- Semantic HTML: `<header>`, `<main>`, `<nav>` (breadcrumb), `<section>` with `aria-labelledby`, `<table>` with `<caption>`, `<th scope="col">`, `<ol>` for timeline, `<ul>` for flags.
- Every interactive control has an accessible name. Icon-only buttons have `aria-label`.
- Focus: visible focus ring (Tailwind `focus-visible:ring-2`) on all interactive elements. Never `outline: none` without replacement.
- Focus management: when a dialog closes after a successful decision, focus returns to the claim `h1`. When navigating, focus moves to `<main>` (`tabIndex={-1}`).
- Skip link present and functional.
- Live regions: a visually hidden `aria-live="polite"` region in the queue announces results count changes; Sonner handles toast announcements.
- Status and severity: always text plus icon. Icons are `aria-hidden="true"`; the text carries the meaning.
- Colour contrast: minimum WCAG AA (4.5:1 for body text, 3:1 for large text and UI borders). Verify badge colours.
- Forms: every input has a visible `<Label>`. Errors use `aria-invalid` and `aria-describedby`.
- Motion: respect `prefers-reduced-motion` for skeleton pulse and any transitions (Tailwind `motion-safe:`).
- Touch targets at least 44 by 44 px on mobile.
- Language: `lang="en"` on `<html>`.
- Dates use `<time dateTime="...">`.

Accessibility test (manual, recorded in README): keyboard-only walk through queue → filter → open claim → request info → return to queue.

---

## 12. Responsive behaviour

Breakpoints (Tailwind defaults):

| Width | Queue | Claim detail | Summary strip |
|---|---|---|---|
| below 768 px (mobile) | Card list | Single column, order defined in 10.3 | 2 by 2 grid |
| 768 to 1023 px (tablet) | Table, horizontal scroll inside container if needed | Single column | 4 across |
| 1024 px and up (desktop) | Table | Two columns | 4 across, optional chart |

Rules:
- Table container has `overflow-x-auto` so the page itself never scrolls sideways.
- Toolbar wraps. Filter controls stack on mobile, sit in a row on md and up.
- Decision dialogs are full screen below sm and centred on sm and up.
- No fixed-height containers that could clip content.

---

## 13. Docker

### 13.1 `Dockerfile` (multi-stage)

```dockerfile
# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/ || exit 1
CMD ["node", "server.js"]
```

Required: `next.config.ts` must set `output: 'standalone'`.

If `npm ci` fails due to a lockfile mismatch, regenerate the lockfile with `npm install` and commit it. Do not switch package managers.

### 13.2 `.dockerignore`

```
node_modules
.next
.git
coverage
*.log
.env
.env.*
!.env.example
Dockerfile
docker-compose.yml
```

### 13.3 `docker-compose.yml`

```yaml
services:
  web:
    build: .
    ports:
      - "3000:3000"
    environment:
      - MOCK_FAILURE_RATE=0.05
    restart: unless-stopped
```

Acceptance: `docker compose up --build` serves the queue at `http://localhost:3000`.

### 13.4 `.gitignore`

Standard Next.js ignores plus `coverage/`, `.env`, `.env*.local`. Keep `.env.example`.

---

## 14. Build order (follow strictly, timing per Section 21.14)

Timing and priority are governed by Section 21.14 and Section 21.1. This section lists the steps in that same order, with a checkpoint for each. Do not start a step until the previous checkpoint passes. Do not start any P2 to P5 item while a P1 item is incomplete.

Record the time spent per step in `docs/DECISIONS.md` under "Build log", against its time box.

**Step 1: Setup (0:00 to 0:20)**
- `npx create-next-app@latest claimroute --typescript --eslint --app --src-dir --tailwind --import-alias "@/*"`
- Runtime deps: `@tanstack/react-query @tanstack/react-table zod react-hook-form @hookform/resolvers date-fns lucide-react sonner @faker-js/faker`
- Dev deps: `vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom prettier`
- shadcn/ui components: button, badge, input, select, table, dialog, skeleton, card, textarea, label, sonner.
- Create the folder structure from Section 3 and the config files from Section 4.
- Domain types and constants (Section 5), Faker seed and fixtures (Section 7).
- Checkpoint: `npm run typecheck` passes; `npm test` exits 0 with `--passWithNoTests`.

**Step 2: P1 baseline (0:20 to 1:20)**
- Domain rules, lifecycle with all six actions and `ADD_NOTE`, audit writer, selectors, URL state (Section 6).
- Service layer with mock latency and failures (Section 8).
- Queue at `/`: search, filter by status, queue, type, and flag; sort; table and responsive card list.
- Claim detail at `/claims/[id]`: header, amounts, flags, routing reasons, documents, audit timeline, decision panel with approve, deny, request info, reroute, and start review.
- Loading, empty, and error states for every surface in Section 10.5.
- Checkpoint: the full workflow works end to end. Commit and tag `baseline`.

**Step 3: P2 differentiators (1:20 to 2:20)**
- Design tokens (21.2), priority score and breakdown (21.7), review assistant (21.8), shortcuts and optimistic decisions with rollback (21.4).
- Each item must pass the done rule in 21.14.
- Checkpoint: commit and tag `differentiators`.

**Step 4: P3 scale and analytics (2:20 to 3:00)**
- Pagination (21.5), memoisation and deferred search (21.6), reports page without CSV (21.9), timeline motion (21.4).
- Checkpoint: commit and tag `scale`.

**Step 5: Tests (3:00 to 3:15)**
- Domain tests and the minimums in 21.13.
- One component test per flow: queue filtering, decision dialog validation, version conflict message.
- Keyboard walk-through from Section 11, recorded in the README.
- Checkpoint: `npm test` passes.

**Step 6: Ship (3:15 to 3:30)**
- Dockerfile, `.dockerignore`, `docker-compose.yml` (Section 13).
- README (Section 16).
- Checkpoint: `docker compose up --build` serves the queue at `http://localhost:3000`.

**Step 7: P4 advanced, only if ahead (3:30 to 3:50)**
- CSV export (21.9), debug panel (21.11), Web Worker path (21.10), in that order of cut priority.
- Each item must pass the done rule before the 3:50 cutoff, or it is removed.

**Step 8: P5 backlog, only if ahead**
- Bulk actions (21.16), then saved filter views (21.17).
- Do not start this step before 3:50.

**Step 9: Final verification (3:50 to 4:00)**
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all exit 0.
- README updated to list what shipped and what was cut, with reasons.

## 15. Testing requirements (summary)

| Area | Minimum tests |
|---|---|
| Flags | One test per rule F1 to F6 (true and false cases) |
| Routing | The six boundary cases in 6.2 |
| Lifecycle | Every row in 6.3 allowed; at least 4 disallowed combinations rejected |
| Decisions | Reserve updates per status; version increments; expectedVersion mismatch throws |
| Audit | Append-only; sequence per claim; entry mapping per action |
| Selectors | Each filter alone; combined filters; each sort; tie-break by id; summary totals |
| URL state | Round-trip; invalid values dropped; defaults omitted |
| Seed | Counts, uniqueness, determinism, fixture routing, reserve invariant |
| Service | Listed in Step 5 |
| Components | Queue filtering via search; decision dialog validation; version conflict message |

Coverage is not a target. Each test must assert a behaviour, not an implementation detail.

---

## 16. README requirements

`README.md` must contain these sections, in this order:

1. **Title and one-line summary.**
2. **Live demo or Docker run instructions.** Include the exact commands: `docker compose up --build` and `npm install && npm run dev`.
3. **Problem.** Three to five sentences on why claim triage matters.
4. **Intended user.** One paragraph describing the claims adjuster and their daily goal.
5. **What the app does.** Bullet list of the workflow (this is the one place where bullets are used, one line each).
6. **Architecture.** Diagram from Section 3 (condensed to the `src/` top level), plus a paragraph on the layers: domain, services, features, app routes.
7. **Data flow.** One paragraph: component → TanStack Query hook → ClaimService → mock store → domain functions → updated store → query invalidation → re-render.
8. **Key technical decisions.** Table with decision, choice, reason, trade-off. Include at least: App Router, pure domain layer, service interface, URL-state filters, client-side filtering, optimistic version token, Faker with fixed seed, Docker multi-stage.
9. **Libraries and why.** Table from Section 2 with one-line reasons.
10. **Simulated data disclosure.** State clearly that all claims, people, policies, and amounts are fictional and generated or hand-written.
11. **Testing.** How to run tests; what is covered; what is not covered.
12. **Accessibility.** What was checked and how.
13. **Assumptions and trade-offs.** Bullet list.
14. **What I would build next.** Bullet list including: real backend with Postgres, append-only audit with hash chaining, authentication and role-based access, server-side pagination, real document storage, multi-tenant isolation, observability, configurable routing rules in a database, e2e tests with Playwright.
15. **Known limitations.**

Length: under 1,200 words. Plain English.

---

## 17. Acceptance criteria (maps to the exercise brief)

The submission is complete only when every item is true.

- [ ] Primary workspace is the claims queue at `/`.
- [ ] Dataset of 120 claims, 12 hand-written, 108 Faker-generated with a fixed seed.
- [ ] At least two exploration methods: search, filter by four dimensions, sort by four fields.
- [ ] Detail view at `/claims/[id]` showing flags, routing reasons, documents, amounts, and audit history.
- [ ] At least one state-changing action; in fact six lifecycle actions plus add note.
- [ ] Every state change writes an append-only audit entry and increments version.
- [ ] Loading, empty, and error states implemented for every surface in 10.5.
- [ ] Responsive: card list below 768 px, table at 768 px and up, detail stacks then splits at 1024 px.
- [ ] Keyboard operable; skip link; focus management; labelled controls; text plus icon for all status.
- [ ] All data labelled simulated.
- [ ] Service layer is the only data access point for components.
- [ ] Pure domain functions unit tested.
- [ ] `docker compose up --build` works.
- [ ] README complete per Section 16.
- [ ] `docs/DECISIONS.md` lists every assumption and deviation from this spec.
- [ ] `lint`, `typecheck`, `test`, `build` all pass.
- [ ] Section 21 Must items complete; Should and Could items shipped or listed as next steps (Section 21.15).

---

## 18. Explicit non-goals

Do not build any of these:

- Real backend, database, or API routes for claims (the Next.js app has no `app/api` routes in this build)
- Authentication or login screens
- Multiple reviewers or user switching
- Real document viewer or upload
- Notifications other than toasts
- Export to PDF (CSV is optional, Section 21.9)
- Dark mode toggle
- Internationalisation
- Charting libraries (reports use CSS bars, Section 21.9)
- Drag and drop
- Keyboard shortcut system
- Infinite scroll or server-side pagination
- Real-time updates or websockets

---

## 19. Time budget and cut order (superseded by Section 21.14)

Total: 4 hours, with the time boxes and cut order in Section 21.14. Section 14 follows the same schedule.

If behind schedule, cut in this order, stopping at the first cut that recovers enough time:
1. Section 21 Could items (CSV export, debug panel, Web Worker), then Should items in reverse order (reports page down to summary numbers only).
2. Card list polish beyond basic layout.
3. The `?simulate=error` demo route (keep the error state itself; drop only the demo trigger).
4. Denial reason free-text. (Keep the enum select.)
5. Tests beyond the minimums in Section 15.

Never cut: domain rules, lifecycle, audit, seed determinism, queue filters, detail view, decision actions, empty and error states, README, Docker.

---

## 20. Definition of done for the agent

The agent reports completion with:

1. The output of `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.
2. The `docs/DECISIONS.md` file, including the build log with time per step.
3. The list of any deviations from this spec, with reasons.
4. The exact commands to run the app with Docker and without it.

---

## 21. Extensions: design, interactivity, pagination, scoring, assistant, reports, performance

This section extends the spec. Where it conflicts with an earlier section, this section wins and the earlier text is superseded.

### 21.0 Corrections and supersessions

- `ADD_NOTE` is added to `DECISION_ACTIONS` (Section 5.1) and to the lifecycle table (Section 6.3). It does not change status, increments `version`, and writes a `NOTE_ADDED` audit entry. Requires a note of at least 10 characters.
- The fixture 3 flag column and the Section 9 drafting fragment are corrected.
- `recharts` is removed from the Step 1 install list and from the Section 2 stack. No charting library is used.
- The `priority` sort definition in Section 6.6 is replaced by Section 21.7.
- The "no pagination" rule in Section 6.7 is replaced by Section 21.5.
- Section 8.1 gains one method: `listAudit(): Promise<AuditEntry[]>`, which returns every audit entry. It is used by the reports page only.
- The time estimates in the original Section 14 summed to about 310 minutes, not 240. Section 14 now follows the time boxes in Section 21.14.

### 21.1 Priorities (ranked)

Build in this order. A lower rank is never started while a higher rank is incomplete.

| Rank | Tier | Items | Why |
|---|---|---|---|
| P1 | Exercise requirements (baseline) | Queue with search, filter, and sort; claim detail; approve, deny, request info, reroute, start review; loading, empty, and error states; responsive layout; keyboard access | These are the brief's mandatory requirements. Without them the submission fails. |
| P2 | Differentiators (Must) | 21.2 design system, 21.7 priority score and breakdown, 21.4 shortcuts and optimistic decisions, 21.8 review assistant | Visible quality and product judgment, the things the evaluation criteria reward |
| P3 | Scale and analytics (Should) | 21.5 pagination, 21.6 memoisation and deferred search, 21.9 reports page, timeline motion | Shows engineering depth and a read-only analytics view |
| P4 | Advanced (Could) | 21.9 CSV export, 21.10 Web Worker, 21.11 debug panel | Shows advanced skills; only if time remains and each passes the done rules |
| P5 | Beyond scope (Backlog) | 21.17 bulk actions, 21.18 saved filter views | Built only after P1 to P4 are finished early |

### 21.2 Design system (Must)

Tokens live in `src/app/globals.css` as CSS custom properties on `:root`. Map them into Tailwind using the method that matches the installed Tailwind version. Do not hard-code hex values in components.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#FAFAF9` | Page background |
| `--surface` | `#FFFFFF` | Table, panels, dialogs |
| `--border` | `#E7E5E4` | 1px dividers and control borders |
| `--text` | `#1C1917` | Primary text (contrast above 15:1 on white) |
| `--text-muted` | `#57534E` | Secondary text (above 7:1 on white) |
| `--accent` | `#0F766E` | The only accent colour (above 5:1 on white) |
| `--accent-hover` | `#115E59` | Primary button hover |
| `--accent-soft` | `#CCFBF1` | Selected row background tint only |
| `--danger` | `#B91C1C` | Deny action, error text |
| `--warning-bg` / `--warning-text` | `#FEF3C7` / `#92400E` | Warning badges |
| `--success-text` | `#166534` | Approved badge text |

Rules:
- Accent appears only in four places: primary buttons, a 2px left rule on the selected row, focus rings, and a small dot beside the wordmark. Nowhere else. This keeps the accent strong without clutter.
- Typeface: Inter via `next/font/google` with `display: 'swap'`. Fallback stack: `system-ui, sans-serif`.
- Type scale: 12, 14, 16, 20, 28 px only. Headings are weight 600. The 28px heading uses letter-spacing `-0.01em`.
- Money and numbers use `font-variant-numeric: tabular-nums`.
- Spacing uses only 4, 8, 12, 16, 24, and 32 px.
- Radius: 8px for controls, 12px for panels.
- Shadows: none, except one subtle shadow on dialogs.
- Icons: 16px inline with text, 20px in headers.
- Motion: 150ms ease-out for hover and focus, 200ms for dialog enter and exit, 4px rise and fade for new timeline entries. All motion is wrapped in `motion-safe:` and disabled under `prefers-reduced-motion`.
- No dark mode (Section 18).

### 21.3 Layout and summary (Must)

- Header: the wordmark "ClaimRoute" with the accent dot, and the subtitle "Claims triage workspace". Reviewer label on the right. No navigation menu beyond the header links to Queue and Reports.
- Replace the four stat cards in `SummaryStrip.tsx` with a single summary line. It is a `<dl>` with four items separated by 1px vertical `--border` rules. Each item has a 28px value and a 12px label. Labels: "Open claims", "Open reserve", "Investigation review", "Oldest open".
- The queue table sits directly on `--surface` with a 1px border. Do not nest cards inside it.
- No charts on the queue page.
- Loading, empty, and error states use the same type scale and spacing as the rest of the page.

### 21.4 Interactivity (Must)

Keyboard shortcuts, implemented in `src/features/shared/useShortcuts.ts`. Ignored when focus is inside an input, textarea, or select.

| Key | Action |
|---|---|
| `/` | Focus the search input |
| `j` | Move focus to the next claim row link in the queue |
| `k` | Move focus to the previous claim row link |
| `Enter` | Open the focused claim (native link behaviour) |
| `?` | Open the shortcuts dialog (`ShortcutsDialog.tsx`) |
| `Esc` | Close any open dialog (native) |

Row navigation queries `a[data-row-link]` in DOM order. Do not keep a separate focus index in state.

Optimistic decisions in `useDecisionMutation`:
1. `onMutate`: snapshot the current detail and list caches. Write a predicted claim into both caches: new status, new queue if rerouted, predicted reserve from the rules in Section 5.4, and `version = expectedVersion + 1`. Append a pending audit entry with `pending: true` (rendered muted).
2. `onError`: restore the snapshot. For `VERSION_CONFLICT`, show the refresh prompt from Section 8.3. For other errors, show the user-facing message and keep the dialog open with the typed values.
3. `onSuccess`: replace the pending entry with the real entry returned by the service.
4. `onSettled`: invalidate the detail and list queries.

Flag rows in the detail view are disclosures. Each shows its code and detail sentence when expanded. Use a button with `aria-expanded` and `aria-controls`.

Timeline entries fade and rise into place when they mount (Section 21.2 motion rules).

### 21.5 Pagination (Should)

- Constant `PAGE_SIZE = 25` in `src/domain/constants.ts`.
- URL parameter `page`: integer, default 1. Invalid values become 1. Values above the last page clamp to the last page.
- Changing any filter or sort resets `page` to 1.
- Pure function in `src/domain/paginate.ts`:

```ts
export interface Page<T> {
  items: T[];
  page: number;       // 1-based, clamped
  pageCount: number;  // at least 1
  total: number;
  from: number;       // 1-based index of first item, 0 when empty
  to: number;         // 1-based index of last item, 0 when empty
}
export function paginate<T>(items: T[], requestedPage: number, pageSize: number): Page<T>;
```

- `Pagination.tsx` renders: "Previous" and "Next" buttons (disabled at bounds, with `aria-label`), numbered page buttons with `aria-current="page"` on the active one, and the text "Showing {from} to {to} of {total} claims".
- The table and card list both render the same page slice.
- Summary line figures always count all claims, not the current page.

### 21.6 Optimisation and deferred search (Should)

- `useMemo` for the pipeline `filter → sort → paginate`, keyed on `[claims, filters, sort, page]`. A separate `useMemo` computes `summarise(claims)` keyed on `[claims]` only.
- `React.memo` on `QueueTableRow` and `QueueCardItem`. Pass the `claim` object from the memoised array so props stay referentially stable.
- Search filtering uses `useDeferredValue(searchText)`. The input stays controlled by the immediate value so typing never lags.
- The URL update for search is debounced by `SEARCH_DEBOUNCE_MS` (250 ms). `SEARCH_DEBOUNCE_MS` is no longer used for filtering.
- TanStack Query: `staleTime: 30_000` for the list and detail queries.
- Test `tests/domain/perf.test.ts`: the full pipeline over 120 claims completes under 50 ms (a loose bound, to avoid flaky failures).
- Manual check: in development, record the commit time of `QueueWorkspace` before and after the change using React Profiler, and note both numbers in `docs/DECISIONS.md`.
- Trade-off: no virtualisation at 120 rows. State this in the README, with virtualisation as the next step for large datasets.

### 21.7 Priority score and breakdown (Must)

`src/domain/scoring.ts`:

```ts
export const FLAG_POINTS: Record<Severity, number> = { HIGH: 30, MEDIUM: 15, LOW: 5 };
export const AGE_POINTS_CAP = 60;

export interface PriorityScore {
  total: number;      // flagPoints + agePoints
  flagPoints: number;
  agePoints: number;
  ageDays: number;    // whole days from reportedAt to now, minimum 0
}

export function priorityScore(claim: Claim, now: Date): PriorityScore;
```

- `flagPoints`: sum of `FLAG_POINTS[flag.severity]` over the claim's flags.
- `agePoints`: `min(ageDays, AGE_POINTS_CAP)`.
- The `priority` sort uses `total`, highest first. Ties break by `id` ascending.
- Detail view: `PriorityScore.tsx` shows the total as a 28px value, with the breakdown beneath it as text: "Flags {flagPoints} · Age {ageDays} days ({agePoints} points)".
- Queue table: add a narrow "Priority" column showing `total`. Use the same `priorityScore` function.
- Tests: no flags and age 0 gives 0; one HIGH flag and age 61 gives 30 plus 60 (cap applied); HIGH plus MEDIUM plus age 10 gives 55; a claim reported in the future relative to `now` gives `ageDays` 0.

### 21.8 Review assistant, simulated (Must)

The assistant is rule-based. It does not call any model, uses no API key, and must be labelled as simulated everywhere it appears.

`src/domain/assistant.ts`:

```ts
export interface AssistantLine { id: string; text: string; }
export function buildAssistantSummary(input: {
  status: ClaimStatus;
  queue: Queue;
  claimedAmount: number;
  reserveAmount: number;
  flags: Flag[];
  documents: Document[];
}): AssistantLine[];
```

Lines are produced in this order, with a maximum of five:

1. **Status line.** "This claim is {status label, lowercase} in the {queue label} queue."
2. **Flags line.** No flags: "No flags were raised, so routing relied on the amount and injury rules." Otherwise: "{n} flag(s) raised: {flag labels joined with commas}."
3. **Documents line.** No documents and amount at or above `DOCUMENT_REQUIREMENT_MIN_AMOUNT`: "No documents are attached yet." No documents below that amount: "No documents are attached; they are not required at this amount." Otherwise: "{n} document(s) attached: {document type labels joined with commas}."
4. **Next-step line.** First matching rule wins:
   - `DUPLICATE_SUSPECT`: "Compare incident dates and documents with the other open claim before deciding."
   - `DOCUMENT_MISMATCH`: "Confirm the incident date with the claimant."
   - `INJURY_INDICATED`: "Check the injury documentation with the specialist before any payment."
   - `DOCUMENT_MISSING`: "Request supporting documents before approving."
   - None of the above: "No blocking issue found; standard review applies."
5. **Reserve line.** For OPEN, IN_REVIEW, INFO_REQUESTED: "Reserve is {amount} while the claim remains open." For APPROVED: "Approved amount is {amount}." For DENIED: "Reserve released; no payment is due."

Wording rules: never use "fraud", "suspicious", or "guilty" in any output. A test scans all fixture outputs for these words.

`AssistantPanel.tsx`:
- Heading "Review assistant" with a "Simulated" badge.
- Caption, in `--text-muted`: "Rule-based summary built from this claim's flags, routing, and documents. No AI model is called."
- Streaming effect: `useTypewriter(lines, enabled)` reveals text one word at a time, every 35 ms. Visible text is `aria-hidden="true"`. The full summary is in a visually hidden element, so screen readers get the complete text immediately and do not announce each word.
- Under `prefers-reduced-motion`, all text appears at once.
- "Regenerate" button restarts the reveal. It produces the same text, since the function is deterministic.
- Tests: fixture 2 (injury) includes the injury next step; fixture 6 (duplicate) includes the duplicate next step; the hook reaches the full text; forbidden words absent from all fixture outputs.

### 21.9 Reports page (Should) and CSV export (Could)

Service change: add `listAudit()` to `ClaimService` and implement it in `mockClaimService.ts`, returning copies of all audit entries.

`src/domain/reports.ts`:

```ts
export interface Report {
  byQueue: Record<Queue, number>;
  byStatus: Record<ClaimStatus, number>;
  decisionsPerDay: { date: string; approved: number; denied: number; rerouted: number; infoRequested: number }[];
  denialReasons: Record<DenialReason, number>;
  approvalRatePercent: number | null;       // approved / (approved + denied) * 100, one decimal
  medianHoursToFirstDecision: number | null;
}
export function buildReport(claims: Claim[], audit: AuditEntry[], now: Date): Report;
```

Rules:
- `decisionsPerDay` covers the 14 days ending on the UTC date of `now`, oldest first, with zero-filled days. Date keys are `YYYY-MM-DD`. Only decision entries count: `APPROVED`, `DENIED`, `REROUTED`, `INFO_REQUESTED`. `NOTE_ADDED` and other actions are excluded.
- `denialReasons` counts claims with status DENIED by `denialReason`. Every key is present, with zero where unused.
- `approvalRatePercent` is `null` when there are no approved or denied claims.
- `medianHoursToFirstDecision`: for each claim with at least one decision entry, take the earliest decision entry's `at` minus `reportedAt`, in hours. Return the median, or `null` if there are none.

`src/app/reports/page.tsx` and `ReportView.tsx`:
- Heading "Reports", plus the simulated notice.
- Headline figures in the same summary-line style as 21.3: approval rate and median hours to first decision.
- "Queue load": table of queues with count and an inline bar, a `div` with width set as a percentage of the largest count, filled with `--accent`. The number is always printed as text.
- "Status": table of counts by status.
- "Decisions, last 14 days": table with one row per day and columns for each decision type.
- "Denial reasons": definition list.
- Loading and error states as in Section 10.5.

Could: `DownloadCsvButton.tsx` exports the "Decisions, last 14 days" table through `toCsv(rows)` in `src/domain/csv.ts`. Build the file with a Blob and an object URL. File name: `claimroute-decisions-YYYY-MM-DD.csv`, using the report date. `toCsv` quotes any field containing a comma, quote, or newline, and doubles embedded quotes.

Tests: `reports.test.ts` covers zero-filled days, approval rate with and without decisions, median with an odd and an even count, and empty input returning nulls and zeros. `csv.test.ts` covers quoting and escaping.

### 21.10 Off-main-thread work (Could)

Activated only when the URL has `?scale=large` on `/`. Normal runs are unchanged, and the 120-claim dataset stays the default (Section 5.3).

- `src/domain/query.ts`: pure function `runQuery({ claims, filters, sort, page, now })` returns the same `Page` result the main thread would produce. It contains no DOM or React code.
- `src/workers/queryWorker.ts`: a thin wrapper. On a `load` message it stores the claims. On a `query` message it runs `runQuery` and posts the result, tagged with a request ID.
- `src/features/queue/useWorkerQuery.ts`: creates the worker with `new Worker(new URL('../../workers/queryWorker.ts', import.meta.url), { type: 'module' })` in an effect and terminates it on unmount. Sends claims once. After that, sends only filters, sort, and page. Ignores any result whose request ID is not the latest.
- `?scale=large` generates 20,000 claims with the same seeded generator, on the main thread, once. Show a loading state while this happens.
- Trade-off for the README: structured cloning the claim array is the main cost, so it is sent once and not on every query. Filters and sort are small.
- Tests: `query.test.ts` covers `runQuery` with the same cases as `selectors.test.ts`, plus pagination. The worker file itself is not unit tested.

### 21.11 Debug panel (Could)

- `src/services/telemetry.ts`: a ring buffer with capacity 20. Each event records `{ id, method, startedAt, durationMs, status: 'ok' | 'error', errorCode, claimId, version }`.
- `withTelemetry(service: ClaimService): ClaimService` wraps each method, records one event per call, and rethrows errors unchanged.
- `DebugPanel.tsx`: shown only when `NODE_ENV !== 'production'` and the URL has `?debug=1`. Fixed to the bottom-left corner, collapsible, with a table of the last 20 calls, plus "Clear" and "Copy JSON" buttons.
- Optional: wrap `QueueWorkspace` in React Profiler and show the last commit duration in the panel.
- Tests: `telemetry.test.ts` covers eviction of the oldest event after 21 calls, and that a failing call records its error code and still rethrows.

### 21.12 File changes

New files:
- `src/app/reports/page.tsx`
- `src/domain/scoring.ts`, `src/domain/paginate.ts`, `src/domain/assistant.ts`, `src/domain/reports.ts`
- `src/domain/csv.ts` (Could), `src/domain/query.ts` (Could)
- `src/features/queue/Pagination.tsx`
- `src/features/claim-detail/PriorityScore.tsx`, `AssistantPanel.tsx`, `useTypewriter.ts`
- `src/features/shared/useShortcuts.ts`, `ShortcutsDialog.tsx`
- `src/features/reports/ReportView.tsx`, `DownloadCsvButton.tsx` (Could)
- `src/services/telemetry.ts` (Could)
- `src/features/debug/DebugPanel.tsx` (Could)
- `src/workers/queryWorker.ts` (Could), `src/features/queue/useWorkerQuery.ts` (Could)
- Tests: `tests/domain/scoring.test.ts`, `paginate.test.ts`, `assistant.test.ts`, `reports.test.ts`, `perf.test.ts`; `tests/domain/csv.test.ts` and `query.test.ts` (Could); `tests/services/telemetry.test.ts` (Could); `tests/features/AssistantPanel.test.tsx`, `Pagination.test.tsx`

Changed files:
- `src/app/globals.css` (tokens), `src/app/layout.tsx` (Inter font, header, shortcuts, legend)
- `src/domain/types.ts` (`ADD_NOTE`), `src/domain/constants.ts` (`PAGE_SIZE`, `FLAG_POINTS`, `AGE_POINTS_CAP`), `src/domain/lifecycle.ts` and `decisions.ts` (`ADD_NOTE`)
- `src/services/claimService.ts` (`listAudit`), `src/services/mockClaimService.ts` (`listAudit`, telemetry hook-up)
- `src/features/queue/SummaryStrip.tsx` (text line), `QueueTable.tsx` (priority column, row link data attribute), `QueueToolbar.tsx`

Removed: any Recharts code and the `recharts` dependency.

### 21.13 Test additions (minimum)

- Scoring: the four cases in 21.7.
- Pagination: first page, last page, clamp above range, empty list returns `pageCount` 1 and `from`/`to` 0.
- URL state: `page` parses, invalid `page` becomes 1, changing a filter resets `page` to 1.
- Assistant: deterministic output, next-step rules in order, forbidden words absent.
- Reports: as listed in 21.9.
- Lifecycle and decisions: `ADD_NOTE` keeps status, increments version, writes `NOTE_ADDED`, and rejects notes under 10 characters.
- Shortcuts: `/` focuses search; `j` and `k` move focus between rows; shortcuts do nothing while typing in an input.
- Pagination component: Next disabled on the last page; `aria-current` on the active page.
- Performance: `perf.test.ts` bound from 21.6.

### 21.14 Time budget, done rules, and cut order

**Done rule.** A feature is done only when it has the happy path, loading, empty, and error states, keyboard access, and at least one test. Anything missing its states is not done, and does not count toward the schedule.

**Time boxes.** Each block has a fixed end time. When a box ends, the item is shipped or cut. It is never extended.

| Time | Block | Items (in order) | Gate |
|---|---|---|---|
| 0:00–0:20 | Setup | Scaffold, install, folder structure, domain types, Faker seed | Typecheck passes |
| 0:20–1:20 | P1 baseline | Queue search, filter, sort; claim detail; approve, deny, request info, reroute, start review; all state messages; responsive layout | Full workflow demoable. Commit and tag `baseline` |
| 1:20–2:20 | P2 differentiators | Design tokens, priority score and breakdown, review assistant, shortcuts, optimistic decisions with rollback | Each item passes the done rule. Commit and tag `differentiators` |
| 2:20–3:00 | P3 scale and analytics | Pagination, reports page, memoisation and deferred search, timeline motion | Commit and tag `scale` |
| 3:00–3:15 | Tests | Domain tests, one component test per flow, keyboard walk-through | `npm test` passes |
| 3:15–3:30 | Ship | Dockerfile, docker-compose, README | `docker compose up --build` serves the queue |
| 3:30–3:50 | P4 advanced, if ahead | CSV export, debug panel, Web Worker path | Each item passes the done rule before the 3:50 cutoff |
| 3:50–4:00 | Final | Lint, typecheck, build, README updated for what shipped or was cut | All four commands exit 0 |

Docker and README start at 3:15 regardless of progress. P1 and P2 are never cut to make room for P4 or P5.

**Early finish.** When a block finishes early, start the next item in the same priority order, then the P5 backlog. Do not wait for the next time box.

**Cut order** (when a block runs late, cut from the bottom up):
1. P5 backlog, all items.
2. P4: Web Worker, then debug panel, then CSV export.
3. P3: memoisation depth (keep `useMemo` on the pipeline only), then reports page reduced to headline figures, then timeline motion.
4. P2: typewriter effect (keep full text, no animation), then shortcuts dialog (keep the shortcut keys), then optimistic updates (keep plain invalidation), then priority column in the table.
5. Never cut from P1, Docker, README, or the test minimums in 21.13.

**Budget check.** Section 14 now follows this schedule. The earlier per-step estimates, which summed to about 310 minutes, have been removed.

### 21.15 Acceptance additions

- [ ] Design tokens defined once in `globals.css`; no hard-coded colours in components; accent used only in the four permitted places.
- [ ] Summary line replaces stat cards; no charts; no Recharts dependency.
- [ ] Shortcuts `/`, `j`, `k`, `?`, and `Esc` work and are ignored inside form fields.
- [ ] Decision updates are optimistic and roll back on error, and the rollback is tested.
- [ ] Pagination at 25 per page, URL-synced, clamped, reset on filter change.
- [ ] Priority score shown in the detail view with its breakdown; sort uses the same function.
- [ ] Review assistant labelled "Simulated", deterministic, streamed for sighted users with full text available to screen readers, and free of forbidden words.
- [ ] Reports page live with headline figures, queue load bars, status counts, 14-day decisions, and denial reasons.
- [ ] Should and Could items: shipped, or listed in the README with the reason.
- [ ] P5 backlog items (21.16, 21.17): shipped only if P1 to P4 finished early; otherwise listed in the README.

### 21.16 Bulk actions (P5 backlog)

- Each row in the queue table has a checkbox with the accessible name "Select claim CLM-…". A header checkbox selects all claims on the current page, with `aria-checked="mixed"` when only some are selected.
- A bulk bar appears when one or more claims are selected: "{n} selected", with "Reroute", "Add note", and "Clear selection" actions.
- Bulk reroute and bulk note apply the same `Decision` to each selected claim through `submitDecision`. Only claims where the action is allowed by `allowedActions` are sent. Skipped claims are listed in the result message with the reason.
- Results are reported as "Applied to {n} claims. {m} skipped: {reasons}." and announced through the live region.
- Selection clears when filters change. Selection is held in component state, not the URL.
- Tests: bulk reroute skips claims whose status does not allow REROUTE; header checkbox state is `mixed` with partial selection.

### 21.17 Saved filter views (P5 backlog)

- The filter and sort state already lives in the URL (Section 6.7). A saved view stores that query string under a name.
- Storage: the service interface gains `saveView(view)`, `listViews()`, and `deleteView(id)`, backed by the in-memory store. Views are simulated and reset on reload, which matches the rest of the mock data.
- UI: a "Views" menu lists saved views. Selecting one navigates to its query string. "Save current view" asks for a name of 2 to 40 characters.
- "Copy link" writes the current full URL to the clipboard and confirms with a toast. Use the Clipboard API inside a try block; on failure, show the URL in a text field so the user can copy it manually.
- Tests: saving a view and reloading its query string restores the same filters; name validation rejects 1 character and 41 characters.

### 21.18 Definition of done additions

The agent also reports:
1. The `docs/DECISIONS.md` build log, with the P-rank and time spent for each item against its time box, and any item cut and why.
2. Before and after commit times for the queue, from the React Profiler check in 21.6.
3. Which Could items were built, and which were deferred to the README.
4. The rule for the assistant's wording, so the interviewer can see it is rule-based and not a model.
