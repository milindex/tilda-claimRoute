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

export const DECISION_ACTIONS = [
  'START_REVIEW',
  'REQUEST_INFO',
  'RECEIVE_INFO',
  'REROUTE',
  'APPROVE',
  'DENY',
  'ADD_NOTE',
] as const;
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

export interface Policy {
  id: string; // format: POL-100000 to POL-199999
  holderName: string;
  productType: ClaimType;
  startDate: string; // ISO date (YYYY-MM-DD)
  city: string;
  state: string; // two-letter code
}

export interface Document {
  id: string; // format: DOC-{claimNumber}-{nn}
  type: DocumentType;
  label: string; // e.g. "Front bumper photos"
  addedAt: string; // ISO datetime
  extractedIncidentDate: string | null; // ISO date; null if not extractable
}

export interface Flag {
  code: FlagCode;
  severity: Severity;
  label: string; // short human label, e.g. "Early claim"
  detail: string; // one sentence explaining why it was raised
}

export interface Claim {
  id: string; // format: CLM-2026-0001 (sequence, 4 digits)
  policyId: string;
  claimantName: string; // copied from policy for convenience
  type: ClaimType;
  incidentDate: string; // ISO date
  reportedAt: string; // ISO datetime, always >= incidentDate
  description: string; // 1 to 3 sentences, plain text
  claimedAmount: number; // USD, integer dollars
  injuryIndicated: boolean;
  documents: Document[];
  status: ClaimStatus;
  queue: Queue; // current queue assignment
  reserveAmount: number; // USD, see Section 5.4
  approvedAmount: number | null;
  denialReason: DenialReason | null;
  flags: Flag[]; // computed, stored for display
  routingReasons: string[]; // human-readable reasons from routing rules
  version: number; // starts at 1, increments on each successful write
  isSimulatedFixture: boolean; // true for the 12 hand-written demo claims
  updatedAt: string; // ISO datetime
}

export interface AuditEntry {
  id: string; // format: AUD-000001, sequential per dataset
  claimId: string;
  sequence: number; // per-claim, starts at 1
  action: AuditAction;
  at: string; // ISO datetime
  actor: string; // always 'Reviewer (simulated)' in this build
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus | null;
  fromQueue: Queue | null;
  toQueue: Queue | null;
  note: string | null;
  denialReason: DenialReason | null;
  approvedAmount: number | null;
  /** True for an optimistic entry shown while a decision is being saved (Section 21.4). */
  pending?: boolean;
}

export interface Decision {
  action: DecisionAction;
  claimId: string;
  expectedVersion: number; // optimistic concurrency token
  note?: string; // required for REQUEST_INFO, DENY, REROUTE, ADD_NOTE; min 10 chars
  denialReason?: DenialReason; // required for DENY
  approvedAmount?: number; // required for APPROVE; must be > 0 and <= claimedAmount
  newQueue?: Queue; // required for REROUTE; must differ from current queue
}
