import { it, expect, afterEach, vi } from 'vitest';
import { readConfig } from '../../src/server/infrastructure/config';
import { live, failure, errors } from '../../src/shared/contracts/http';
import { getHealth } from '../../src/client/lib/api-client';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it.each([{}, null, { APP_ENV: 'stage' }, { APP_ENV: 'test', LOG_LEVEL: 'trace' }])(
  'rejects invalid config %j',
  (v) => {
    expect(() => readConfig(v)).toThrow();
  },
);
it('defaults safely', () => {
  expect(readConfig({ APP_ENV: 'production' }).level).toBe('info');
  expect(readConfig({ APP_ENV: 'development' }).level).toBe('debug');
  expect(readConfig({ APP_ENV: 'test', LOG_LEVEL: 'warn' }).level).toBe('warn');
});
const id = crypto.randomUUID();
const body = { success: true, data: { status: 'ok' } };
const error = { success: false, error: { code: 'NOT_FOUND', message: 'missing' }, requestId: id };
it('strict envelopes and public codes', () => {
  expect(Object.fromEntries(Object.entries(errors).map(([k, [status]]) => [k, status]))).toEqual({
    VALIDATION_ERROR: 400,
    BAD_REQUEST: 400,
    UNAUTHENTICATED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    UNSUPPORTED_MEDIA_TYPE: 415,
    RATE_LIMITED: 429,
    INTERNAL_ERROR: 500,
    SERVICE_UNAVAILABLE: 503,
  });
  live.parse(body);
  failure.parse(error);
  expect(live.safeParse({ ...body, internal: 1 }).success).toBe(false);
  expect(failure.safeParse({ ...error, requestId: 'fake' }).success).toBe(false);
});
const headers = { 'X-Request-Id': id, 'Content-Type': 'application/json' };
const signal = new AbortController().signal;
it.each([
  [200, '{'],
  [200, '{}'],
  [500, JSON.stringify(body)],
  [200, JSON.stringify(error)],
] as const)('rejects invalid %i %s', async (status, text) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(text, { status, headers })));
  await expect(getHealth(signal)).rejects.toMatchObject({ kind: 'protocol', requestId: id });
});
it('rejects HTML', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>')));
  await expect(getHealth(signal)).rejects.toMatchObject({ kind: 'protocol' });
});
it('distinguishes business failures', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(error, { status: 404, headers })));
  await expect(getHealth(signal)).rejects.toMatchObject({ kind: 'business', requestId: id });
});
it('network, cancel, timeout and no retry', async () => {
  const fetcher = vi.fn().mockRejectedValue(Error('offline'));
  vi.stubGlobal('fetch', fetcher);
  await expect(getHealth(signal)).rejects.toMatchObject({ kind: 'network' });
  await expect(getHealth(AbortSignal.abort())).rejects.toMatchObject({ kind: 'cancelled' });
  const timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
  await expect(getHealth(signal)).rejects.toMatchObject({ kind: 'timeout' });
  expect(timer).toHaveBeenCalledWith(10000);
  expect(fetcher).toHaveBeenCalledTimes(3);
});
