import { createMiddleware } from 'hono/factory';
import { matchedRoutes } from 'hono/route';
import type { ContextEnv } from '../infrastructure/config';
export const requestId = createMiddleware<ContextEnv>(async (c, next) => {
  const id = crypto.randomUUID();
  c.set('requestId', id);
  c.header('X-Request-Id', id);
  await next();
});
export const securityHeaders = createMiddleware<ContextEnv>(async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('X-Robots-Tag', 'noindex,nofollow');
  await next();
});
const levels = { debug: 0, info: 1, warn: 2, error: 3 };
export const requestLogger = createMiddleware<ContextEnv>(async (c, next) => {
  const start = performance.now();
  await next();
  const status = c.res.status;
  const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
  if (levels[level] < levels[c.get('level') ?? 'info']) return;
  const route = matchedRoutes(c).findLast((r) => r.method !== 'ALL')?.path ?? 'unmatched';
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      event: 'http.request',
      requestId: c.get('requestId'),
      method: c.req.method,
      route,
      status,
      durationMs: Math.round(performance.now() - start),
      code: c.get('code') ?? null,
    }),
  );
});
