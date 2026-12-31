import { HEALTH, errors, failure, live } from '../../shared/contracts/http';
export class ApiError extends Error {
  constructor(
    readonly kind: 'network' | 'timeout' | 'cancelled' | 'protocol' | 'business',
    readonly requestId?: string | null,
  ) {
    super(kind);
  }
}
export async function getHealth(signal: AbortSignal) {
  const timeout = AbortSignal.timeout(10000);
  const combined = AbortSignal.any([signal, timeout]);
  let id: string | null = null;
  try {
    const res = await fetch(HEALTH, { signal: combined, mode: 'same-origin', redirect: 'error' });
    id = res.headers.get('X-Request-Id');
    if (res.headers.get('Content-Type')?.split(';')[0] !== 'application/json')
      throw new ApiError('protocol', id);
    const value: unknown = await res.json();
    if (res.status === 200 && live.safeParse(value).success)
      return { requestId: id, status: 'ok' as const };
    const problem = failure.safeParse(value);
    if (
      problem.success &&
      errors[problem.data.error.code][0] === res.status &&
      id === problem.data.requestId
    )
      throw new ApiError('business', id);
    throw new ApiError('protocol', id);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(
      signal.aborted
        ? 'cancelled'
        : timeout.aborted
          ? 'timeout'
          : e instanceof SyntaxError
            ? 'protocol'
            : 'network',
      id,
    );
  }
}
