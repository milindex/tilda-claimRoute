import type {
  AuditEntry,
  ClaimStatus,
  ClaimType,
  Decision,
  DenialReason,
  Document,
  Flag,
  Queue,
} from '@/domain/types';

import { createClaimService as createMockClaimService } from './mockClaimService';
import { withTelemetry } from './telemetry';

export interface CreateClaimInput {
  claimantName: string;
  /** Existing policy id (POL-######) or a new one to create alongside the claim. */
  policyId: string;
  type: ClaimType;
  /** ISO date; required when the policy id does not exist yet. */
  policyStartDate?: string;
  /** ISO date (YYYY-MM-DD). */
  incidentDate: string;
  claimedAmount: number;
  description: string;
  injuryIndicated: boolean;
}

export interface ClaimService {
  /** Returns all claims, no server-side filters. */
  listClaims(): Promise<ClaimListItem[]>;
  /** Throws ServiceError NOT_FOUND when the claim does not exist. */
  getClaim(id: string): Promise<ClaimDetail>;
  getAudit(claimId: string): Promise<AuditEntry[]>;
  /** Returns every audit entry in the dataset (used by the reports page). */
  listAudit(): Promise<AuditEntry[]>;
  /** Registers a new OPEN claim, creating the policy record when it does not exist. */
  createClaim(input: CreateClaimInput): Promise<ClaimDetail>;
  submitDecision(decision: Decision): Promise<{ claim: ClaimDetail; entry: AuditEntry[] }>;
}

export interface ClaimListItem {
  id: string;
  claimantName: string;
  policyId: string;
  type: ClaimType;
  status: ClaimStatus;
  denialReason: DenialReason | null;
  queue: Queue;
  claimedAmount: number;
  reserveAmount: number;
  reportedAt: string;
  updatedAt: string;
  /** Included so client-side search can match description text (Section 6.6). */
  description: string;
  flags: Flag[];
  version: number;
  injuryIndicated: boolean;
  isSimulatedFixture: boolean;
}

export interface ClaimDetail extends ClaimListItem {
  incidentDate: string;
  documents: Document[];
  approvedAmount: number | null;
  routingReasons: string[];
  policyStartDate: string;
  city: string;
  state: string;
}

export function createClaimService(): ClaimService {
  return createMockClaimService();
}

/** Default singleton service used by the UI. All instances share the module-level store. */
export const claimService: ClaimService = withTelemetry(createClaimService());
