import type {
  ClaimStatus,
  ClaimType,
  DenialReason,
  DocumentType,
  FlagCode,
  Queue,
  Severity,
} from './types';

export const AMOUNT_RANGE: Record<ClaimType, { min: number; max: number; median: number }> = {
  AUTO: { min: 300, max: 25000, median: 4000 },
  PROPERTY: { min: 500, max: 120000, median: 15000 },
};

export const OUTLIER_MULTIPLIER = 3; // amount > 3 * median triggers AMOUNT_OUTLIER
export const EARLY_CLAIM_DAYS = 30; // reported within 30 days of policy start
export const DUPLICATE_WINDOW_DAYS = 3; // same policy, incident within 3 days
export const FAST_TRACK_MAX_AMOUNT = 1500; // amount at or below this can fast-track
export const SPECIALIST_AMOUNT_MIN = 20000; // reserved for specialist when no injury (see routing)
export const DOCUMENT_REQUIREMENT_MIN_AMOUNT = 2000; // above this, at least one document required
export const DENIAL_NOTE_MIN_LENGTH = 10;
export const NOTE_MIN_LENGTH = 10;
export const SEARCH_DEBOUNCE_MS = 250;
export const DEFAULT_SORT = { field: 'age', direction: 'asc' } as const; // oldest first
export const PAGE_SIZE = 25;

/** Priority score points per flag severity (AGENT.md Section 21.7). */
export const FLAG_POINTS: Record<Severity, number> = { HIGH: 30, MEDIUM: 15, LOW: 5 };
/** Maximum age points a claim can earn in the priority score (Section 21.7). */
export const AGE_POINTS_CAP = 60;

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

export const FLAG_LABELS: Record<FlagCode, string> = {
  DUPLICATE_SUSPECT: 'Possible duplicate',
  EARLY_CLAIM: 'Early claim',
  AMOUNT_OUTLIER: 'Unusually high amount',
  DOCUMENT_MISSING: 'No documents attached',
  DOCUMENT_MISMATCH: 'Document date mismatch',
  INJURY_INDICATED: 'Injury reported',
};

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  PHOTOS: 'Photos',
  POLICE_REPORT: 'Police report',
  REPAIR_ESTIMATE: 'Repair estimate',
  INVOICE: 'Invoice',
  MEDICAL_NOTE: 'Medical note',
  SURVEYOR_REPORT: 'Surveyor report',
};
