import { env, applyD1Migrations, type D1Migration, SELF } from 'cloudflare:test';
import { it, expect, vi } from 'vitest';
import { createRoute, z } from '@hono/zod-openapi';
import { createApp } from '../../src/server/app';
import { createDatabase } from '../../src/server/infrastructure/database/client';
import { parent, child } from '../fixtures/schema';
import { eq } from 'drizzle-orm';
import { live, ready, failure, HEALTH } from '../../src/shared/contracts/http';
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- Workers exposes bindings via Cloudflare.Env
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      APP_ENV: string;
      MIGRATIONS: D1Migration[];
    }
  }
}
const app = createApp(true);
const bindings = { APP_ENV: 'test', DB: env.DB };
const broken = {
  APP_ENV: 'test',
  get DB(): D1Database {
    throw Error('private SQL');
  },
};
function check(res: Response, status: number) {
  expect(res.status).toBe(status);
  expect(res.headers.get('Cache-Control')).toBe('no-store');
  expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
  expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
  expect(res.headers.get('X-Robots-Tag')).toBe('noindex,nofollow');
  expect(res.headers.has('Access-Control-Allow-Origin')).toBe(false);
  return z.uuidv4().parse(res.headers.get('X-Request-Id'));
}
it('serves worker liveness without touching DB', async () => {
  const res = await app.request(HEALTH, {}, broken);
  check(res, 200);
  live.parse(await res.json());
  const actual = await SELF.fetch('https://local' + HEALTH);
  check(actual, 200);
  live.parse(await actual.json());
});
it('checks local D1', async () => {
  const res = await SELF.fetch('https://local' + HEALTH + '/ready');
  check(res, 200);
  ready.parse(await res.json());
});
it('documents contracts', async () => {
  const res = await app.request('/api/v1/openapi.json', {}, bindings);
  check(res, 200);
  const spec = z
    .object({
      openapi: z.literal('3.1.0'),
      paths: z.record(
        z.string(),
        z.object({
          get: z.object({
            responses: z.record(
              z.string(),
              z.object({
                headers: z.object({ 'X-Request-Id': z.object({ required: z.literal(true) }) }),
                content: z.object({
                  'application/json': z.object({
                    schema: z.object({ properties: z.object({ success: z.object({}) }) }),
                  }),
                }),
              }),
            ),
          }),
        }),
      ),
    })
    .parse(await res.json());
  expect(Object.keys(spec.paths[HEALTH]?.get.responses ?? {})).toEqual(['200', '500']);
  expect(Object.keys(spec.paths[HEALTH + '/ready']?.get.responses ?? {})).toEqual([
    '200',
    '500',
    '503',
  ]);
});
it.each([HEALTH + '/ready', '/api/v1/openapi.json'])('production excludes %s', async (path) => {
  const res = await createApp().request(path, {}, { ...bindings, APP_ENV: 'production' });
  check(res, 404);
  failure.parse(await res.json());
});
it.each([
  ['/api', 404, 'NOT_FOUND'],
  ['/api/none', 404, 'NOT_FOUND'],
  [HEALTH + '/ready', 503, 'SERVICE_UNAVAILABLE'],
  ['/api/throw', 500, 'INTERNAL_ERROR'],
  ['/api/validate', 400, 'VALIDATION_ERROR'],
] as const)('safe error %s', async (path, status, code) => {
  const test = createApp(true);
  test.get('/api/throw', () => {
    throw Error('private SQL');
  });
  test.openapi(
    createRoute({
      path: '/api/validate',
      method: 'get',
      request: { query: z.object({ required: z.string() }) },
      responses: { 200: { description: 'test' } },
    }),
    (c) => c.text('ok', 200),
  );
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    const forged = crypto.randomUUID();
    const res = await test.request(
      path + '?secret=private',
      { headers: { 'X-Request-Id': forged, Cookie: 'private' } },
      broken,
    );
    const id = check(res, status);
    expect(id).not.toBe(forged);
    const body = failure.parse(await res.json());
    expect(body.requestId).toBe(id);
    expect(body.error.code).toBe(code);
    const line = String(log.mock.calls.at(-1)?.[0]);
    expect(line + JSON.stringify(body)).not.toMatch(/private|SQL|stack|Zod/);
    const record = z
      .object({ durationMs: z.number().nonnegative(), timestamp: z.iso.datetime() })
      .passthrough()
      .parse(JSON.parse(line));
    expect(record).toMatchObject({
      level: status >= 500 ? 'error' : 'warn',
      requestId: id,
      status,
      code,
      method: 'GET',
      event: 'http.request',
      route: status === 404 ? 'unmatched' : path,
    });
  } finally {
    log.mockRestore();
  }
});
it('fails invalid config and respects log thresholds', async () => {
  check(await app.request(HEALTH, {}, { ...bindings, APP_ENV: 'bad' }), 500);
  const log = vi.spyOn(console, 'log');
  try {
    check(await app.request(HEALTH, {}, { ...bindings, LOG_LEVEL: 'error' }), 200);
    expect(log).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});
it('isolated migration, constraints and CRUD', async () => {
  const ledger = () =>
    env.DB.prepare('SELECT * FROM d1_migrations ORDER BY id LIMIT 2')
      .all()
      .then((r) => r.results);
  await applyD1Migrations(env.DB, env.MIGRATIONS);
  const first = await ledger();
  expect(first).toHaveLength(1);
  await applyD1Migrations(env.DB, env.MIGRATIONS);
  expect(await ledger()).toEqual(first);
  const db = createDatabase(env.DB);
  await db.insert(parent).values({ id: 1, label: "a'b" });
  expect(await db.select().from(parent).limit(1)).toEqual([{ id: 1, label: "a'b" }]);
  await expect(db.insert(parent).values({ id: 2, label: "a'b" }).run()).rejects.toThrow();
  await expect(db.insert(child).values({ id: 1, parentId: 9 }).run()).rejects.toThrow();
  await db.update(parent).set({ label: 'updated' }).where(eq(parent.id, 1));
  expect(await db.select().from(parent).limit(1)).toEqual([{ id: 1, label: 'updated' }]);
  await db.delete(parent).where(eq(parent.id, 1));
  expect(await db.select().from(parent).limit(1)).toEqual([]);
});
