import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { parseQueueUrl, serialiseQueueUrl } from '@/domain/urlState';
import { createClaimService } from '@/services/claimService';
import { ServiceError } from '@/services/errors';
import { getStore, resetStore } from '@/services/serviceStore';
import { createTelemetryBuffer, withTelemetry } from '@/services/telemetry';

import { enableFastMockServiceEnv } from '../helpers/serviceEnv';

async function expectServiceError(
  promise: Promise<unknown>,
  code: ServiceError['code'],
  message?: string,
): Promise<ServiceError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ServiceError);
    if (!(error instanceof ServiceError)) {
      throw new Error('Expected a ServiceError rejection.');
    }
    expect(error.code).toBe(code);
    if (message !== undefined) expect(error.message).toBe(message);
    return error;
  }
  throw new Error('Expected promise to reject with a ServiceError.');
}

let restoreEnv: () => void = () => undefined;

beforeEach(() => {
  resetStore();
  restoreEnv = enableFastMockServiceEnv();
});

afterEach(() => {
  restoreEnv();
  resetStore();
});

describe('21.17 saved filter views service', () => {
  it('saves a named view with a sequential id, trimmed name, normalised query and ISO timestamp', async () => {
    const service = createClaimService();
    const before = Date.now();

    const saved = await service.saveView({
      name: '  High priority  ',
      query: ' queue=INVESTIGATE&sort=priority ',
    });

    expect(saved.id).toBe('VIEW-000001');
    expect(saved.name).toBe('High priority');
    expect(saved.query).toBe('?queue=INVESTIGATE&sort=priority');
    expect(Number.isFinite(Date.parse(saved.createdAt))).toBe(true);
    expect(Date.parse(saved.createdAt)).toBeGreaterThanOrEqual(before);
    expect(getStore().views).toEqual([saved]);

    const second = await service.saveView({ name: 'Default view', query: '' });
    expect(second.id).toBe('VIEW-000002');
    expect(second.query).toBe('');
  });

  it('listViews returns deep copies in id order', async () => {
    const service = createClaimService();
    const first = await service.saveView({ name: 'First view', query: '?status=OPEN' });
    const second = await service.saveView({ name: 'Second view', query: '?status=DENIED' });

    first.name = 'Tampered first';
    second.query = '?status=APPROVED';

    const listed = await service.listViews();
    expect(listed.map((view) => view.id)).toEqual(['VIEW-000001', 'VIEW-000002']);
    expect(listed.map((view) => view.name)).toEqual(['First view', 'Second view']);
    expect(listed.map((view) => view.query)).toEqual(['?status=OPEN', '?status=DENIED']);

    listed[0]!.name = 'Tampered list';
    listed.push({ ...listed[0]!, id: 'VIEW-999999' });

    const reloaded = await service.listViews();
    expect(reloaded).toHaveLength(2);
    expect(reloaded[0]?.name).toBe('First view');
  });

  it('deleteView removes a saved view and rejects an unknown id with NOT_FOUND', async () => {
    const service = createClaimService();
    const first = await service.saveView({ name: 'Keep view', query: '?status=OPEN' });
    const second = await service.saveView({ name: 'Remove view', query: '?status=DENIED' });

    await expect(service.deleteView(second.id)).resolves.toBeUndefined();

    const remaining = await service.listViews();
    expect(remaining.map((view) => view.id)).toEqual([first.id]);
    expect(getStore().views).toHaveLength(1);

    await expectServiceError(
      service.deleteView(second.id),
      'NOT_FOUND',
      'This saved view could not be found.',
    );
    await expectServiceError(
      service.deleteView('VIEW-999999'),
      'NOT_FOUND',
      'This saved view could not be found.',
    );
    expect(await service.listViews()).toHaveLength(1);
  });

  it('validates the view name: rejects 1 character, 41 characters and blank names, accepts 2..40', async () => {
    const service = createClaimService();
    const message = 'View name must be between 2 and 40 characters.';

    await expectServiceError(
      service.saveView({ name: 'A', query: '' }),
      'VALIDATION_FAILED',
      message,
    );
    await expectServiceError(
      service.saveView({ name: 'a'.repeat(41), query: '' }),
      'VALIDATION_FAILED',
      message,
    );
    await expectServiceError(
      service.saveView({ name: '', query: '' }),
      'VALIDATION_FAILED',
      message,
    );
    await expectServiceError(
      service.saveView({ name: '   ', query: '' }),
      'VALIDATION_FAILED',
      message,
    );
    await expectServiceError(
      service.saveView({ name: '  A  ', query: '' }),
      'VALIDATION_FAILED',
      message,
    );
    expect(getStore().views).toHaveLength(0);

    const minLength = await service.saveView({ name: '  AB  ', query: '' });
    expect(minLength.name).toBe('AB');
    const maxLength = await service.saveView({ name: 'b'.repeat(40), query: '' });
    expect(maxLength.name).toHaveLength(40);
  });

  it('normalises the query string and allows the empty default view', async () => {
    const service = createClaimService();

    const noPrefix = await service.saveView({ name: 'Open only', query: 'status=OPEN' });
    expect(noPrefix.query).toBe('?status=OPEN');

    const withPrefix = await service.saveView({
      name: 'With prefix',
      query: '?queue=STANDARD&sort=amount&dir=desc',
    });
    expect(withPrefix.query).toBe('?queue=STANDARD&sort=amount&dir=desc');

    const trimmed = await service.saveView({ name: 'Trimmed', query: '  q=water  ' });
    expect(trimmed.query).toBe('?q=water');

    const empty = await service.saveView({ name: 'Default view', query: '   ' });
    expect(empty.query).toBe('');

    await expectServiceError(
      service.saveView({ name: 'Too long query', query: `q=${'x'.repeat(2000)}` }),
      'VALIDATION_FAILED',
      'View query must be 2000 characters or fewer.',
    );
    await expectServiceError(
      service.saveView({ name: 'Control chars', query: '?q=a\nb' }),
      'VALIDATION_FAILED',
      'View query contains unsupported characters.',
    );
  });

  it('saving a view and reloading its query string restores the same filters', async () => {
    const service = createClaimService();
    const original =
      'status=OPEN,IN_REVIEW&queue=STANDARD&type=AUTO&flag=EARLY_CLAIM&q=water&sort=priority&dir=asc&page=2';

    const saved = await service.saveView({ name: 'Water claims', query: original });
    expect(saved.query).toBe(`?${original}`);

    const replayed = parseQueueUrl(saved.query);
    expect(replayed).toEqual(parseQueueUrl(original));
    expect(replayed).toEqual({
      q: 'water',
      status: ['OPEN', 'IN_REVIEW'],
      queue: ['STANDARD'],
      type: ['AUTO'],
      flag: ['EARLY_CLAIM'],
      sort: { field: 'priority', direction: 'asc' },
      page: 2,
    });
    expect(serialiseQueueUrl(replayed)).toBe(
      '?q=water&status=OPEN,IN_REVIEW&queue=STANDARD&type=AUTO&flag=EARLY_CLAIM&sort=priority&page=2',
    );
  });

  it('resetStore clears saved views', async () => {
    const service = createClaimService();
    await service.saveView({ name: 'Temporary view', query: '?status=OPEN' });
    expect(await service.listViews()).toHaveLength(1);

    resetStore();

    expect(getStore().views).toEqual([]);
    expect(await service.listViews()).toEqual([]);
  });

  it('telemetry wraps saveView, listViews and deleteView with null claimId and version', async () => {
    const buffer = createTelemetryBuffer();
    const tracked = withTelemetry(createClaimService(), buffer);

    const saved = await tracked.saveView({ name: 'Tracked view', query: '?status=OPEN' });
    await tracked.listViews();
    await tracked.deleteView(saved.id);
    await expectServiceError(tracked.deleteView(saved.id), 'NOT_FOUND');

    const events = buffer.list();
    expect(events.map((event) => event.method)).toEqual([
      'saveView',
      'listViews',
      'deleteView',
      'deleteView',
    ]);
    expect(events.map((event) => event.status)).toEqual(['ok', 'ok', 'ok', 'error']);
    for (const event of events) {
      expect(event.claimId).toBeNull();
      expect(event.version).toBeNull();
    }
    expect(events[0]?.errorCode).toBeNull();
    expect(events[3]?.errorCode).toBe('NOT_FOUND');
  });
});
