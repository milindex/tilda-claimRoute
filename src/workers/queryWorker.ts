import { runQuery, type WorkerRequest, type WorkerResponse } from '../domain/query';
import type { QueueClaim } from '../domain/selectors';

/**
 * Minimal worker global surface. The worker is bundled with the DOM lib (no webworker lib
 * types), so this avoids depending on `DedicatedWorkerGlobalScope` declarations.
 */
interface WorkerScope {
  postMessage: (message: WorkerResponse<QueueClaim>) => void;
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<WorkerRequest<QueueClaim>>) => void,
  ) => void;
}

const scope = self as unknown as WorkerScope;

let storedClaims: QueueClaim[] = [];

scope.addEventListener('message', (event) => {
  const message = event.data;

  if (message.type === 'load') {
    storedClaims = message.claims;
    return;
  }

  if (message.type === 'query') {
    try {
      const pageData = runQuery({
        claims: storedClaims,
        filters: message.filters,
        sort: message.sort,
        page: message.page,
        now: new Date(message.now),
      });
      scope.postMessage({ type: 'result', requestId: message.requestId, pageData });
    } catch (error) {
      scope.postMessage({
        type: 'error',
        requestId: message.requestId,
        message: error instanceof Error ? error.message : 'The queue query could not be run.',
      });
    }
  }
});
