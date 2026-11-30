export class NetworkTimeoutError extends Error {
  readonly isTimeout = true;
  readonly retryable = true;

  constructor(message: string) {
    super(message);
    this.name = 'NetworkTimeoutError';
  }
}

export async function withNetworkTimeout<T>(
  operation: PromiseLike<T>,
  timeoutMs = 15_000,
  timeoutMessage = 'Request timed out on slow mobile data. Check your signal and tap to retry.',
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new NetworkTimeoutError(timeoutMessage));
    }, timeoutMs);
  });

  try {
    return await Promise.race([Promise.resolve(operation), timeoutPromise]);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export function isRetryableNetworkError(error: unknown): boolean {
  if (!error) return false;
  if (error instanceof NetworkTimeoutError) return true;
  const message = error instanceof Error ? error.message : String(error);
  return /timed out|timeout|failed to fetch|networkerror|network request failed|load failed|offline|aborted/i.test(message);
}

export function formatWeakNetworkError(error: unknown, fallback: string): string {
  if (error instanceof NetworkTimeoutError) return error.message;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'You appear to be offline. Reconnect to mobile data or Wi-Fi and try again.';
  }
  if (isRetryableNetworkError(error)) {
    return 'The connection dropped on slow data. Tap again to retry safely.';
  }
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}
