// Prefer native cancellation; retain bounded requests where AbortSignal.timeout is absent.
// Keep the deadline alive until the caller has consumed the response body as well.
export async function withRequestTimeout(milliseconds, operation) {
  if (typeof globalThis.AbortSignal?.timeout === 'function') {
    return operation(AbortSignal.timeout(milliseconds));
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), milliseconds);
  try {
    return await operation(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}
