import { describe, expect, it } from 'vitest';

import { FIXTURE_CLAIMS } from '@/data/fixtures';
import {
  buildAssistantSummary,
  type AssistantLine,
  type AssistantSummaryInput,
} from '@/domain/assistant';
import { QUEUE_LABELS, STATUS_LABELS } from '@/domain/constants';
import type { Claim, FlagCode } from '@/domain/types';
import { formatMoney } from '@/lib/format';

import { makeDocument, makeFlag } from './helpers';

function makeInput(overrides: Partial<AssistantSummaryInput> = {}): AssistantSummaryInput {
  return {
    status: 'OPEN',
    queue: 'FAST_TRACK',
    claimedAmount: 1200,
    reserveAmount: 1200,
    flags: [],
    documents: [],
    ...overrides,
  };
}

function fixtureClaim(id: string): Claim {
  const claim = FIXTURE_CLAIMS.find((item) => item.id === id);
  if (!claim) throw new Error(`Missing fixture ${id}`);
  return claim;
}

function inputFromClaim(claim: Claim): AssistantSummaryInput {
  return {
    status: claim.status,
    queue: claim.queue,
    claimedAmount: claim.claimedAmount,
    reserveAmount: claim.reserveAmount,
    flags: claim.flags,
    documents: claim.documents,
  };
}

function lineById(lines: readonly AssistantLine[], id: string): AssistantLine {
  const line = lines.find((candidate) => candidate.id === id);
  if (!line) throw new Error(`Missing assistant line ${id}`);
  return line;
}

describe('21.8 / 21.13 buildAssistantSummary', () => {
  it('is deterministic, stays within five lines and always emits the same id order', () => {
    const input = makeInput({
      flags: [makeFlag('INJURY_INDICATED')],
      documents: [makeDocument()],
    });

    const firstRun = buildAssistantSummary(input);
    const secondRun = buildAssistantSummary(input);

    expect(secondRun).toEqual(firstRun);
    expect(firstRun).toHaveLength(5);
    expect(firstRun.length).toBeLessThanOrEqual(5);
    expect(firstRun.map((line) => line.id)).toEqual([
      'status',
      'flags',
      'documents',
      'next-step',
      'reserve',
    ]);
    for (const line of firstRun) {
      expect(line.text.length).toBeGreaterThan(0);
    }
  });

  it('maps every fixture claim to a complete summary with matching status and reserve lines', () => {
    expect(FIXTURE_CLAIMS).toHaveLength(12);

    for (const claim of FIXTURE_CLAIMS) {
      const lines = buildAssistantSummary(inputFromClaim(claim));
      expect(lines).toHaveLength(5);
      expect(
        lines.map((line) => line.id),
        claim.id,
      ).toEqual(['status', 'flags', 'documents', 'next-step', 'reserve']);

      expect(lineById(lines, 'status').text, claim.id).toBe(
        `This claim is ${STATUS_LABELS[claim.status].toLowerCase()} in the ${QUEUE_LABELS[claim.queue].toLowerCase()} queue.`,
      );

      const expectedReserve =
        claim.status === 'APPROVED'
          ? `Approved amount is ${formatMoney(claim.reserveAmount)}.`
          : claim.status === 'DENIED'
            ? 'Reserve released; no payment is due.'
            : `Reserve is ${formatMoney(claim.reserveAmount)} while the claim remains open.`;
      expect(lineById(lines, 'reserve').text, claim.id).toBe(expectedReserve);
    }
  });

  it('includes the injury next step for fixture 2 and the duplicate next step for fixture 6', () => {
    const injuryLines = buildAssistantSummary(inputFromClaim(fixtureClaim('CLM-2026-0002')));
    expect(lineById(injuryLines, 'next-step').text).toBe(
      'Check the injury documentation with the specialist before any payment.',
    );

    const duplicateLines = buildAssistantSummary(inputFromClaim(fixtureClaim('CLM-2026-0006')));
    expect(lineById(duplicateLines, 'next-step').text).toBe(
      'Compare incident dates and documents with the other open claim before deciding.',
    );
  });

  it('applies next-step rules in priority order when multiple flags are present', () => {
    const cases: Array<[FlagCode[], string]> = [
      [
        ['DOCUMENT_MISSING', 'INJURY_INDICATED', 'DOCUMENT_MISMATCH', 'DUPLICATE_SUSPECT'],
        'Compare incident dates and documents with the other open claim before deciding.',
      ],
      [
        ['DOCUMENT_MISSING', 'INJURY_INDICATED', 'DOCUMENT_MISMATCH'],
        'Confirm the incident date with the claimant.',
      ],
      [
        ['DOCUMENT_MISSING', 'INJURY_INDICATED'],
        'Check the injury documentation with the specialist before any payment.',
      ],
      [['DOCUMENT_MISSING'], 'Request supporting documents before approving.'],
      [['EARLY_CLAIM'], 'No blocking issue found; standard review applies.'],
      [[], 'No blocking issue found; standard review applies.'],
    ];

    for (const [codes, expected] of cases) {
      const lines = buildAssistantSummary(
        makeInput({ flags: codes.map((code) => makeFlag(code)) }),
      );
      expect(lineById(lines, 'next-step').text).toBe(expected);
    }
  });

  it('words the documents line for no documents above/below the threshold and for attached documents', () => {
    const noDocsRequired = makeInput({
      claimedAmount: 2000,
      reserveAmount: 2000,
      documents: [],
    });
    expect(lineById(buildAssistantSummary(noDocsRequired), 'documents').text).toBe(
      'No documents are attached yet.',
    );

    const noDocsNotRequired = makeInput({
      claimedAmount: 1999,
      reserveAmount: 1999,
      documents: [],
    });
    expect(lineById(buildAssistantSummary(noDocsNotRequired), 'documents').text).toBe(
      'No documents are attached; they are not required at this amount.',
    );

    const multipleDocs = makeInput({
      documents: [makeDocument({ type: 'PHOTOS' }), makeDocument({ type: 'REPAIR_ESTIMATE' })],
    });
    expect(lineById(buildAssistantSummary(multipleDocs), 'documents').text).toBe(
      '2 documents attached: Photos, Repair estimate.',
    );

    const singleDoc = makeInput({
      documents: [makeDocument({ type: 'POLICE_REPORT' })],
    });
    expect(lineById(buildAssistantSummary(singleDoc), 'documents').text).toBe(
      '1 document attached: Police report.',
    );
  });

  it('words the flags line for zero, one and multiple flags', () => {
    const zero = buildAssistantSummary(makeInput({ flags: [] }));
    expect(lineById(zero, 'flags').text).toBe(
      'No flags were raised, so routing relied on the amount and injury rules.',
    );

    const one = buildAssistantSummary(makeInput({ flags: [makeFlag('INJURY_INDICATED')] }));
    expect(lineById(one, 'flags').text).toBe('1 flag raised: Injury reported.');

    const two = buildAssistantSummary(
      makeInput({
        flags: [makeFlag('DUPLICATE_SUSPECT'), makeFlag('INJURY_INDICATED')],
      }),
    );
    expect(lineById(two, 'flags').text).toBe(
      '2 flags raised: Possible duplicate, Injury reported.',
    );
  });

  it('words the reserve line per status (open, approved, denied)', () => {
    for (const status of ['OPEN', 'IN_REVIEW', 'INFO_REQUESTED'] as const) {
      const lines = buildAssistantSummary(
        makeInput({ status, queue: 'STANDARD', reserveAmount: 5000 }),
      );
      expect(lineById(lines, 'reserve').text).toBe(
        'Reserve is $5,000 while the claim remains open.',
      );
    }

    const approved = buildAssistantSummary(
      makeInput({ status: 'APPROVED', queue: 'STANDARD', reserveAmount: 4200 }),
    );
    expect(lineById(approved, 'reserve').text).toBe('Approved amount is $4,200.');

    const denied = buildAssistantSummary(
      makeInput({ status: 'DENIED', queue: 'STANDARD', reserveAmount: 0 }),
    );
    expect(lineById(denied, 'reserve').text).toBe('Reserve released; no payment is due.');
  });

  it('uses lowercase labels in the status line', () => {
    const lines = buildAssistantSummary(
      makeInput({ status: 'IN_REVIEW', queue: 'SPECIALIST_INJURY' }),
    );
    expect(lineById(lines, 'status').text).toBe(
      'This claim is in review in the injury specialist queue.',
    );
  });

  it('never contains forbidden words in any fixture or synthetic output (case-insensitive)', () => {
    const texts: string[] = [];

    for (const claim of FIXTURE_CLAIMS) {
      for (const line of buildAssistantSummary(inputFromClaim(claim))) {
        texts.push(line.text);
      }
    }

    const allFlags: FlagCode[] = [
      'DUPLICATE_SUSPECT',
      'EARLY_CLAIM',
      'AMOUNT_OUTLIER',
      'DOCUMENT_MISSING',
      'DOCUMENT_MISMATCH',
      'INJURY_INDICATED',
    ];
    const syntheticInputs: AssistantSummaryInput[] = [
      makeInput(),
      makeInput({
        status: 'APPROVED',
        queue: 'STANDARD',
        claimedAmount: 52000,
        reserveAmount: 50000,
        flags: allFlags.map((code) => makeFlag(code)),
        documents: [],
      }),
      makeInput({
        status: 'DENIED',
        queue: 'INVESTIGATE',
        claimedAmount: 5000,
        reserveAmount: 0,
        flags: [makeFlag('DOCUMENT_MISMATCH')],
        documents: [makeDocument({ type: 'SURVEYOR_REPORT' })],
      }),
      makeInput({
        status: 'INFO_REQUESTED',
        queue: 'STANDARD',
        claimedAmount: 2300,
        reserveAmount: 2300,
        flags: [makeFlag('DOCUMENT_MISSING')],
        documents: [],
      }),
    ];

    for (const input of syntheticInputs) {
      for (const line of buildAssistantSummary(input)) {
        texts.push(line.text);
      }
    }

    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) {
      expect(text).not.toMatch(/fraud/i);
      expect(text).not.toMatch(/suspicious/i);
      expect(text).not.toMatch(/guilty/i);
    }
  });
});
