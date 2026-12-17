const MOCK_ENV_KEYS = ['MOCK_LATENCY_MIN_MS', 'MOCK_LATENCY_MAX_MS', 'MOCK_FAILURE_RATE'] as const;

/**
 * Sets the mock service env vars to zero latency and no random failure for a test.
 * Returns a restore function to call in afterEach.
 */
export function enableFastMockServiceEnv(): () => void {
  const previous = new Map<string, string | undefined>();
  for (const key of MOCK_ENV_KEYS) {
    previous.set(key, process.env[key]);
    process.env[key] = '0';
  }
  return () => {
    for (const [key, value] of previous) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  };
}
