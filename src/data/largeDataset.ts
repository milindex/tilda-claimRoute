import { faker } from '@faker-js/faker';

import { AMOUNT_RANGE } from '@/domain/constants';
import { computeFlags } from '@/domain/flags';
import { routeClaim } from '@/domain/routing';
import {
  DENIAL_REASONS,
  type Claim,
  type ClaimStatus,
  type ClaimType,
  type DenialReason,
  type Document,
} from '@/domain/types';
import {
  AUTO_DESCRIPTION_TEMPLATES,
  INTERSECTIONS,
  PROPERTY_DESCRIPTION_TEMPLATES,
  ROOMS,
  fillDescriptionTemplate,
} from '@/data/descriptionBank';
import { DATASET_NOW, generateClaimedAmount } from '@/data/generate';
import type { ClaimListItem } from '@/services/claimService';

/** Number of simulated claims generated for the `?scale=large` queue (AGENT.md 21.10). */
export const LARGE_DATASET_SIZE = 20_000;

/** Distinct fixed seed so the large dataset is deterministic and independent of the default seed. */
const LARGE_DATASET_SEED = 20261217;
const LARGE_CLAIM_ID_START = 10_001;
const POLICY_ID_START = 100_000;

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

const POLICY_START_MIN_MS = Date.UTC(2023, 0, 1);
const POLICY_START_MAX_MS = Date.UTC(2026, 5, 30);
const INCIDENT_MAX_MS = Date.UTC(2026, 11, 1);
const DATASET_NOW_MS = DATASET_NOW.getTime();

function randomInt(min: number, max: number): number {
  return faker.number.int({ min, max });
}

function randomPercent(): number {
  return randomInt(1, 100);
}

function addDays(ms: number, days: number): number {
  return ms + days * DAY_MS;
}

function toIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Type split 60% AUTO / 40% PROPERTY, matching the default dataset (Section 5.3). */
function typeForIndex(index: number): ClaimType {
  return index % 5 < 3 ? 'AUTO' : 'PROPERTY';
}

/** Status mix per 20 claims: 45% OPEN, 20% IN_REVIEW, 10% INFO_REQUESTED, 15% APPROVED, 10% DENIED. */
function statusForIndex(index: number): ClaimStatus {
  const slot = index % 20;
  if (slot < 9) return 'OPEN';
  if (slot < 13) return 'IN_REVIEW';
  if (slot < 15) return 'INFO_REQUESTED';
  if (slot < 18) return 'APPROVED';
  return 'DENIED';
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

function generateApprovedReserve(claimedAmount: number): number {
  const raw = Math.round((claimedAmount * randomInt(80, 100)) / 100);
  const rounded = Math.round(raw / 10) * 10;
  return Math.min(claimedAmount, Math.max(10, rounded));
}

/**
 * Minimal earlier-reported open claim on the same policy used only to let the real
 * `computeFlags` F1 rule raise DUPLICATE_SUSPECT for a small deterministic slice of claims.
 * The worker queue never needs cross-claim duplicate analysis at scale.
 */
function makeEarlierOpenClaim(incidentDate: string, reportedAt: string): Claim {
  return {
    id: 'CLM-2026-00000',
    policyId: 'POL-000000',
    claimantName: 'Simulated earlier claim',
    type: 'AUTO',
    incidentDate,
    reportedAt,
    description: 'Synthetic context claim for duplicate flag evaluation.',
    claimedAmount: 1000,
    injuryIndicated: false,
    documents: [],
    status: 'OPEN',
    queue: 'FAST_TRACK',
    reserveAmount: 1000,
    approvedAmount: null,
    denialReason: null,
    flags: [],
    routingReasons: [],
    version: 1,
    isSimulatedFixture: false,
    updatedAt: reportedAt,
  };
}

interface LargeClaimDraft {
  claim: Claim;
  policyStartDate: string;
  reserveAmount: number;
  denialReason: DenialReason | null;
}

function buildDraft(index: number): LargeClaimDraft {
  const type = typeForIndex(index);
  const status = statusForIndex(index);
  const id = `CLM-2026-${String(LARGE_CLAIM_ID_START + index).padStart(5, '0')}`;
  const policyId = `POL-${String(POLICY_ID_START + index).padStart(6, '0')}`;
  const claimantName = faker.person.fullName();

  const policyStartSpanDays = Math.floor((POLICY_START_MAX_MS - POLICY_START_MIN_MS) / DAY_MS);
  const policyStartMs = addDays(POLICY_START_MIN_MS, randomInt(0, policyStartSpanDays));

  // Every 41st claim is reported shortly after the policy start so EARLY_CLAIM flags exist
  // deterministically; the rest use the same 0-900 day incident window as the default generator.
  const earlyClaim = index % 41 === 17;
  const maxIncidentOffsetDays = Math.max(
    0,
    Math.min(900, Math.floor((INCIDENT_MAX_MS - policyStartMs) / DAY_MS)),
  );
  const incidentOffsetDays = earlyClaim ? 7 : randomInt(0, maxIncidentOffsetDays);
  const incidentMs = Math.min(INCIDENT_MAX_MS, addDays(policyStartMs, incidentOffsetDays));

  const reportedOffsetDays = earlyClaim ? 2 : randomInt(0, 14);
  const reportedTimeMs = earlyClaim
    ? 9 * HOUR_MS + randomInt(0, 59) * MINUTE_MS
    : randomInt(8, 17) * HOUR_MS + randomInt(0, 59) * MINUTE_MS;
  const reportedMs = Math.min(
    DATASET_NOW_MS,
    incidentMs + reportedOffsetDays * DAY_MS + reportedTimeMs,
  );

  const updatedMs =
    status === 'OPEN'
      ? Math.min(DATASET_NOW_MS, reportedMs + MINUTE_MS)
      : Math.min(
          DATASET_NOW_MS,
          reportedMs + randomInt(4, 14 * 24) * HOUR_MS + randomInt(0, 59) * MINUTE_MS,
        );

  const claimedAmount = generateClaimedAmount(type);
  const injuryIndicated = type === 'AUTO' && randomPercent() <= 8;
  const description = generateDescription(type);

  const incidentDate = toIsoDate(incidentMs);
  const reportedAt = new Date(reportedMs).toISOString();
  const updatedAt = new Date(updatedMs).toISOString();

  // Lightweight synthetic document list used only for F4/F5 flag evaluation; the queue list
  // item does not include documents.
  const documentCount = randomInt(0, 3);
  const hasMismatch = randomPercent() <= 5;
  const mismatchShiftDays = randomInt(1, 5) * (randomPercent() <= 50 ? 1 : -1);
  const documents: Document[] = [];
  for (let docIndex = 0; docIndex < documentCount; docIndex += 1) {
    documents.push({
      id: `DOC-${id}-${String(docIndex + 1).padStart(2, '0')}`,
      type: 'PHOTOS',
      label: 'Damage photos',
      addedAt: new Date(reportedMs).toISOString(),
      extractedIncidentDate:
        hasMismatch && docIndex === 0 ? toIsoDate(addDays(incidentMs, mismatchShiftDays)) : null,
    });
  }

  let reserveAmount = claimedAmount;
  let denialReason: DenialReason | null = null;
  if (status === 'APPROVED') {
    reserveAmount = generateApprovedReserve(claimedAmount);
  } else if (status === 'DENIED') {
    reserveAmount = 0;
    denialReason = faker.helpers.arrayElement(DENIAL_REASONS);
  }

  const claim: Claim = {
    id,
    policyId,
    claimantName,
    type,
    incidentDate,
    reportedAt,
    description,
    claimedAmount,
    injuryIndicated,
    documents,
    status,
    queue: 'STANDARD',
    reserveAmount,
    approvedAmount: null,
    denialReason,
    flags: [],
    routingReasons: [],
    version: 1,
    isSimulatedFixture: false,
    updatedAt,
  };

  return {
    claim,
    policyStartDate: toIsoDate(policyStartMs),
    reserveAmount,
    denialReason,
  };
}

/**
 * Generates `count` deterministic simulated queue list items for the `?scale=large` mode.
 * Re-seeds Faker locally with a fixed seed on each call, so repeated calls return deep-equal
 * results and generation is linear in `count`.
 */
export function buildLargeClaims(count: number = LARGE_DATASET_SIZE): ClaimListItem[] {
  faker.seed(LARGE_DATASET_SEED);

  const total = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const claims: ClaimListItem[] = [];

  for (let index = 0; index < total; index += 1) {
    const { claim, policyStartDate, reserveAmount, denialReason } = buildDraft(index);

    const duplicateContext =
      index % 50 === 23
        ? [
            makeEarlierOpenClaim(
              claim.incidentDate,
              new Date(Date.parse(claim.reportedAt) - DAY_MS).toISOString(),
            ),
          ]
        : [];

    const flags = computeFlags(claim, {
      policyStartDate,
      otherOpenClaims: duplicateContext,
      medianAmountForType: AMOUNT_RANGE[claim.type].median,
    });
    const routing = routeClaim(claim, flags);

    claims.push({
      id: claim.id,
      claimantName: claim.claimantName,
      policyId: claim.policyId,
      type: claim.type,
      status: claim.status,
      denialReason,
      queue: routing.queue,
      claimedAmount: claim.claimedAmount,
      reserveAmount,
      reportedAt: claim.reportedAt,
      updatedAt: claim.updatedAt,
      description: claim.description,
      flags,
      version: 1,
      injuryIndicated: claim.injuryIndicated,
      isSimulatedFixture: false,
    });
  }

  return claims;
}
