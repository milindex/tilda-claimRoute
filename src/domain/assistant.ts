import { formatMoney } from '@/lib/format';

import {
  DOCUMENT_REQUIREMENT_MIN_AMOUNT,
  DOCUMENT_TYPE_LABELS,
  FLAG_LABELS,
  QUEUE_LABELS,
  STATUS_LABELS,
} from './constants';
import type { ClaimStatus, Document, Flag, FlagCode, Queue } from './types';

export interface AssistantLine {
  id: string;
  text: string;
}

export interface AssistantSummaryInput {
  status: ClaimStatus;
  queue: Queue;
  claimedAmount: number;
  reserveAmount: number;
  flags: Flag[];
  documents: Document[];
}

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

function buildStatusLine(status: ClaimStatus, queue: Queue): AssistantLine {
  return {
    id: 'status',
    text: `This claim is ${STATUS_LABELS[status].toLowerCase()} in the ${QUEUE_LABELS[queue].toLowerCase()} queue.`,
  };
}

function buildFlagsLine(flags: Flag[]): AssistantLine {
  if (flags.length === 0) {
    return {
      id: 'flags',
      text: 'No flags were raised, so routing relied on the amount and injury rules.',
    };
  }

  const labels = flags.map((flag) => FLAG_LABELS[flag.code]).join(', ');
  return {
    id: 'flags',
    text: `${flags.length} ${pluralize(flags.length, 'flag', 'flags')} raised: ${labels}.`,
  };
}

function buildDocumentsLine(documents: Document[], claimedAmount: number): AssistantLine {
  if (documents.length === 0) {
    return {
      id: 'documents',
      text:
        claimedAmount >= DOCUMENT_REQUIREMENT_MIN_AMOUNT
          ? 'No documents are attached yet.'
          : 'No documents are attached; they are not required at this amount.',
    };
  }

  const labels = documents.map((document) => DOCUMENT_TYPE_LABELS[document.type]).join(', ');
  return {
    id: 'documents',
    text: `${documents.length} ${pluralize(documents.length, 'document', 'documents')} attached: ${labels}.`,
  };
}

const NEXT_STEP_RULES: ReadonlyArray<{ code: FlagCode; text: string }> = [
  {
    code: 'DUPLICATE_SUSPECT',
    text: 'Compare incident dates and documents with the other open claim before deciding.',
  },
  {
    code: 'DOCUMENT_MISMATCH',
    text: 'Confirm the incident date with the claimant.',
  },
  {
    code: 'INJURY_INDICATED',
    text: 'Check the injury documentation with the specialist before any payment.',
  },
  {
    code: 'DOCUMENT_MISSING',
    text: 'Request supporting documents before approving.',
  },
];

const FALLBACK_NEXT_STEP = 'No blocking issue found; standard review applies.';

function buildNextStepLine(flags: Flag[]): AssistantLine {
  const presentCodes = new Set(flags.map((flag) => flag.code));
  const rule = NEXT_STEP_RULES.find((candidate) => presentCodes.has(candidate.code));

  return {
    id: 'next-step',
    text: rule?.text ?? FALLBACK_NEXT_STEP,
  };
}

function buildReserveLine(status: ClaimStatus, reserveAmount: number): AssistantLine {
  if (status === 'APPROVED') {
    return {
      id: 'reserve',
      text: `Approved amount is ${formatMoney(reserveAmount)}.`,
    };
  }

  if (status === 'DENIED') {
    return {
      id: 'reserve',
      text: 'Reserve released; no payment is due.',
    };
  }

  return {
    id: 'reserve',
    text: `Reserve is ${formatMoney(reserveAmount)} while the claim remains open.`,
  };
}

/**
 * Builds the simulated, rule-based review assistant summary (AGENT.md Section 21.8).
 * Pure and deterministic: no model or external service is called. Produces at most
 * five lines in a stable order with stable ids.
 */
export function buildAssistantSummary(input: AssistantSummaryInput): AssistantLine[] {
  return [
    buildStatusLine(input.status, input.queue),
    buildFlagsLine(input.flags),
    buildDocumentsLine(input.documents, input.claimedAmount),
    buildNextStepLine(input.flags),
    buildReserveLine(input.status, input.reserveAmount),
  ];
}
