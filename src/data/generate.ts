import { faker } from '@faker-js/faker';

import { AMOUNT_RANGE } from '@/domain/constants';
import {
  DENIAL_REASONS,
  type Claim,
  type ClaimStatus,
  type ClaimType,
  type Document,
  type DocumentType,
  type Policy,
} from '@/domain/types';
import {
  AUTO_DESCRIPTION_TEMPLATES,
  INTERSECTIONS,
  PROPERTY_DESCRIPTION_TEMPLATES,
  ROOMS,
  fillDescriptionTemplate,
} from '@/data/descriptionBank';

/**
 * Dataset scale (AGENT.md Section 5.3 / 7.1).
 *
 * Policies: 90 generated + 11 fixture policies = 101.
 * Claims: 108 generated (CLM-2026-0013..0120) + 12 fixtures = 120.
 * Type split across all 120 claims is exactly 72 AUTO / 48 PROPERTY (60% / 40%):
 * the 8 AUTO / 4 PROPERTY fixtures plus 64 AUTO / 44 PROPERTY generated claims.
 */
export const FIXTURE_CLAIM_COUNT = 12;
export const GENERATED_CLAIM_COUNT = 108;
export const TOTAL_CLAIM_COUNT = FIXTURE_CLAIM_COUNT + GENERATED_CLAIM_COUNT;
export const GENERATED_POLICY_COUNT = 90;
export const FIRST_GENERATED_CLAIM_SEQUENCE = FIXTURE_CLAIM_COUNT + 1;

/** Date window in which the dataset is considered to have been produced. */
export const DATASET_NOW = new Date('2026-12-17T23:59:59.000Z');

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const POLICY_START_FROM = new Date('2023-01-01T00:00:00.000Z');
const POLICY_START_TO = new Date('2026-06-30T00:00:00.000Z');
const INCIDENT_MAX = new Date('2026-12-01T00:00:00.000Z');

/** 72 policies carry one claim each; 18 carry two claims (72 + 36 = 108). */
const SINGLE_CLAIM_POLICY_COUNT = 72;
const DOUBLE_CLAIM_POLICY_COUNT = GENERATED_POLICY_COUNT - SINGLE_CLAIM_POLICY_COUNT;
/** 5% of generated claims duplicate an existing policy with a close incident date. */
const DUPLICATE_SCENARIO_COUNT = Math.round(GENERATED_CLAIM_COUNT * 0.05);

/**
 * Generated status mix (AGENT.md 5.3): 45% OPEN, 20% IN_REVIEW, 10% INFO_REQUESTED,
 * 15% APPROVED, 10% DENIED. Counts sum to 108.
 */
const STATUS_PLAN: ReadonlyArray<readonly [ClaimStatus, number]> = [
  ['OPEN', 49],
  ['IN_REVIEW', 22],
  ['INFO_REQUESTED', 11],
  ['APPROVED', 15],
  ['DENIED', 11],
];

const AUTO_ALLOWED_DOCUMENT_TYPES: readonly DocumentType[] = [
  'PHOTOS',
  'POLICE_REPORT',
  'REPAIR_ESTIMATE',
  'INVOICE',
];

const PROPERTY_ALLOWED_DOCUMENT_TYPES: readonly DocumentType[] = [
  'PHOTOS',
  'REPAIR_ESTIMATE',
  'INVOICE',
  'SURVEYOR_REPORT',
];

const DOCUMENT_LABELS: Record<DocumentType, readonly string[]> = {
  PHOTOS: ['Damage photos', 'Incident scene photos', 'Close-up damage photos'],
  POLICE_REPORT: ['Police incident report'],
  REPAIR_ESTIMATE: ['Repair estimate from approved garage', 'Repair estimate from local body shop'],
  INVOICE: ['Repair invoice', 'Replacement invoice'],
  MEDICAL_NOTE: ['Medical note from treating clinic', 'Hospital assessment note'],
  SURVEYOR_REPORT: ['Surveyor inspection report', 'Independent surveyor report'],
};

/**
 * A generated claim before derived fields (flags, queue, routing reasons, version) are
 * computed by the seed builder in `src/data/seed.ts`.
 */
export type GeneratedClaimDraft = Omit<Claim, 'queue' | 'flags' | 'routingReasons' | 'version'>;

export interface GeneratedDataset {
  policies: Policy[];
  claims: GeneratedClaimDraft[];
}

interface PolicyPlan {
  productType: ClaimType;
  claimCount: 1 | 2;
}

function randomInt(min: number, max: number): number {
  return faker.number.int({ min, max });
}

function randomPercent(): number {
  return randomInt(1, 100);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function clampDate(date: Date, min: Date, max: Date): Date {
  if (date.getTime() < min.getTime()) return new Date(min.getTime());
  if (date.getTime() > max.getTime()) return new Date(max.getTime());
  return new Date(date.getTime());
}

function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i);
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

function buildStatusSequence(): ClaimStatus[] {
  const sequence: ClaimStatus[] = [];
  for (const [status, count] of STATUS_PLAN) {
    for (let i = 0; i < count; i += 1) {
      sequence.push(status);
    }
  }
  return shuffle(sequence);
}

function buildPolicyPlans(): PolicyPlan[] {
  // The 18 two-claim policies are AUTO; with 28 AUTO and 44 PROPERTY single-claim policies
  // this yields exactly 64 AUTO and 44 PROPERTY generated claims.
  const singlePlans: PolicyPlan[] = [
    ...Array.from({ length: 28 }, (): PolicyPlan => ({ productType: 'AUTO', claimCount: 1 })),
    ...Array.from({ length: 44 }, (): PolicyPlan => ({ productType: 'PROPERTY', claimCount: 1 })),
  ];
  const doublePlans: PolicyPlan[] = Array.from(
    { length: DOUBLE_CLAIM_POLICY_COUNT },
    (): PolicyPlan => ({ productType: 'AUTO', claimCount: 2 }),
  );
  return shuffle([...singlePlans, ...doublePlans]);
}

function nextUniquePolicyId(usedIds: Set<string>): string {
  for (;;) {
    const id = `POL-${randomInt(100000, 199999)}`;
    if (!usedIds.has(id)) {
      usedIds.add(id);
      return id;
    }
  }
}

export function generatePolicy(usedPolicyIds: Set<string>, productType: ClaimType): Policy {
  const start = faker.date.between({ from: POLICY_START_FROM, to: POLICY_START_TO });
  return {
    id: nextUniquePolicyId(usedPolicyIds),
    holderName: faker.person.fullName(),
    productType,
    startDate: toIsoDate(start),
    city: faker.location.city(),
    state: faker.location.state({ abbreviated: true }),
  };
}

function generateIncidentDate(policyStartDate: string): Date {
  const start = new Date(`${policyStartDate}T00:00:00.000Z`);
  const offsetDays = randomInt(0, 900);
  return clampDate(addDays(start, offsetDays), start, INCIDENT_MAX);
}

function generateReportedAt(incidentDate: Date): string {
  const addedDays = randomInt(0, 14);
  const reported = addDays(incidentDate, addedDays);
  reported.setUTCHours(randomInt(8, 17), randomInt(0, 59), 0, 0);
  return reported.toISOString();
}

export function generateClaimedAmount(type: ClaimType): number {
  const { min, max, median } = AMOUNT_RANGE[type];
  const pivot = Math.round(median * 1.5);
  const raw = randomPercent() <= 70 ? randomInt(min, pivot) : randomInt(pivot, max);
  const rounded = Math.round(raw / 10) * 10;
  return Math.min(max, Math.max(min, rounded));
}

function generateDescription(type: ClaimType): string {
  if (type === 'AUTO') {
    const template = faker.helpers.arrayElement(AUTO_DESCRIPTION_TEMPLATES);
    const intersection = faker.helpers.arrayElement(INTERSECTIONS);
    return fillDescriptionTemplate(template, { intersection });
  }
  const template = faker.helpers.arrayElement(PROPERTY_DESCRIPTION_TEMPLATES);
  const room = faker.helpers.arrayElement(ROOMS);
  return fillDescriptionTemplate(template, { room });
}

function allowedDocumentTypes(type: ClaimType, injuryIndicated: boolean): DocumentType[] {
  if (type === 'PROPERTY') return [...PROPERTY_ALLOWED_DOCUMENT_TYPES];
  return injuryIndicated
    ? [...AUTO_ALLOWED_DOCUMENT_TYPES, 'MEDICAL_NOTE']
    : [...AUTO_ALLOWED_DOCUMENT_TYPES];
}

function generateDocuments(
  claimSequence: string,
  incidentDate: Date,
  reportedAt: string,
  type: ClaimType,
  injuryIndicated: boolean,
): Document[] {
  const count = randomInt(0, 3);
  const allowed = allowedDocumentTypes(type, injuryIndicated);
  const reported = new Date(reportedAt);
  const documents: Document[] = [];

  for (let i = 0; i < count; i += 1) {
    const docType = faker.helpers.arrayElement(allowed);
    const label = faker.helpers.arrayElement(DOCUMENT_LABELS[docType]);
    const addedAt = new Date(
      Math.min(DATASET_NOW.getTime(), reported.getTime() + randomInt(1, 7 * 24) * HOUR_MS),
    );

    // 90% of documents have no extractable date. Of the non-null ones, 95% match the claim.
    let extractedIncidentDate: string | null = null;
    if (randomPercent() > 90) {
      if (randomPercent() <= 95) {
        extractedIncidentDate = toIsoDate(incidentDate);
      } else {
        const shiftDays = randomInt(1, 5) * (randomPercent() <= 50 ? 1 : -1);
        extractedIncidentDate = toIsoDate(addDays(incidentDate, shiftDays));
      }
    }

    documents.push({
      id: `DOC-${claimSequence}-${String(i + 1).padStart(2, '0')}`,
      type: docType,
      label,
      addedAt: addedAt.toISOString(),
      extractedIncidentDate,
    });
  }

  return documents;
}

function generateUpdatedAt(status: ClaimStatus, reportedAt: string): string {
  const reported = new Date(reportedAt);
  if (status === 'OPEN') {
    // An OPEN claim has only the opening and routing audit entries; routing happens
    // one minute after the claim is reported, which is the claim's last update.
    return new Date(reported.getTime() + 60_000).toISOString();
  }
  const updated = new Date(reported.getTime() + randomInt(4, 14 * 24) * HOUR_MS);
  return new Date(Math.min(updated.getTime(), DATASET_NOW.getTime())).toISOString();
}

function generateApprovedAmount(claimedAmount: number): number {
  const raw = Math.round((claimedAmount * randomInt(80, 100)) / 100);
  const rounded = Math.round(raw / 10) * 10;
  return Math.min(claimedAmount, Math.max(10, rounded));
}

interface MakeClaimInput {
  policy: Policy;
  sequence: number;
  status: ClaimStatus;
  incidentDate: Date;
}

function makeClaim({
  policy,
  sequence,
  status,
  incidentDate,
}: MakeClaimInput): GeneratedClaimDraft {
  const claimSequence = String(sequence).padStart(4, '0');
  const reportedAt = generateReportedAt(incidentDate);
  const claimedAmount = generateClaimedAmount(policy.productType);
  const injuryIndicated = policy.productType === 'AUTO' && randomPercent() <= 8;
  const description = generateDescription(policy.productType);
  const documents = generateDocuments(
    claimSequence,
    incidentDate,
    reportedAt,
    policy.productType,
    injuryIndicated,
  );

  if (status === 'APPROVED') {
    const approvedAmount = generateApprovedAmount(claimedAmount);
    return {
      id: `CLM-2026-${claimSequence}`,
      policyId: policy.id,
      claimantName: policy.holderName,
      type: policy.productType,
      incidentDate: toIsoDate(incidentDate),
      reportedAt,
      description,
      claimedAmount,
      injuryIndicated,
      documents,
      status,
      reserveAmount: approvedAmount,
      approvedAmount,
      denialReason: null,
      isSimulatedFixture: false,
      updatedAt: generateUpdatedAt(status, reportedAt),
    };
  }

  if (status === 'DENIED') {
    return {
      id: `CLM-2026-${claimSequence}`,
      policyId: policy.id,
      claimantName: policy.holderName,
      type: policy.productType,
      incidentDate: toIsoDate(incidentDate),
      reportedAt,
      description,
      claimedAmount,
      injuryIndicated,
      documents,
      status,
      reserveAmount: 0,
      approvedAmount: null,
      denialReason: faker.helpers.arrayElement(DENIAL_REASONS),
      isSimulatedFixture: false,
      updatedAt: generateUpdatedAt(status, reportedAt),
    };
  }

  return {
    id: `CLM-2026-${claimSequence}`,
    policyId: policy.id,
    claimantName: policy.holderName,
    type: policy.productType,
    incidentDate: toIsoDate(incidentDate),
    reportedAt,
    description,
    claimedAmount,
    injuryIndicated,
    documents,
    status,
    reserveAmount: claimedAmount,
    approvedAmount: null,
    denialReason: null,
    isSimulatedFixture: false,
    updatedAt: generateUpdatedAt(status, reportedAt),
  };
}

/**
 * Generates the 90 policies and 108 claims (CLM-2026-0013..0120).
 * The caller (`buildDataset`) must call `faker.seed(20260101)` once before invoking this.
 */
export function generatePoliciesAndClaims(
  fixturePolicyIds: Iterable<string> = [],
): GeneratedDataset {
  const usedPolicyIds = new Set<string>(fixturePolicyIds);
  const statuses = buildStatusSequence();
  const policyPlans = buildPolicyPlans();

  const policies: Policy[] = [];
  const claims: GeneratedClaimDraft[] = [];

  let statusIndex = 0;
  let sequence = FIRST_GENERATED_CLAIM_SEQUENCE;
  let doublePoliciesSeen = 0;

  for (const plan of policyPlans) {
    const policy = generatePolicy(usedPolicyIds, plan.productType);
    policies.push(policy);

    const policyStart = new Date(`${policy.startDate}T00:00:00.000Z`);
    let firstIncidentDate: Date | null = null;

    for (let claimIndex = 0; claimIndex < plan.claimCount; claimIndex += 1) {
      const status = statuses[statusIndex];
      statusIndex += 1;
      if (status === undefined) {
        throw new Error('Status sequence exhausted while generating claims.');
      }

      let incidentDate: Date;
      if (claimIndex === 0 || firstIncidentDate === null) {
        incidentDate = generateIncidentDate(policy.startDate);
      } else if (doublePoliciesSeen < DUPLICATE_SCENARIO_COUNT) {
        // Duplicate scenario: incident within 2 days of the other claim on this policy.
        const shifted = addDays(firstIncidentDate, randomInt(-2, 2));
        incidentDate = clampDate(shifted, policyStart, INCIDENT_MAX);
      } else {
        // Ordinary second claim on a shared policy: keep incidents well outside the
        // duplicate window so it is not flagged as a possible duplicate.
        do {
          incidentDate = generateIncidentDate(policy.startDate);
        } while (Math.abs(incidentDate.getTime() - firstIncidentDate.getTime()) <= 3 * DAY_MS);
      }

      if (claimIndex === 0) {
        firstIncidentDate = incidentDate;
      }

      claims.push(makeClaim({ policy, sequence, status, incidentDate }));
      sequence += 1;
    }

    if (plan.claimCount === 2) {
      doublePoliciesSeen += 1;
    }
  }

  return { policies, claims };
}

/** Number of single-claim policies, exported for the seed builder/tests. */
export const GENERATED_SINGLE_CLAIM_POLICIES = SINGLE_CLAIM_POLICY_COUNT;
