import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { errors, failure, live, ready, HEALTH, type Code } from '../shared/contracts/http';
import { requestId, requestLogger, securityHeaders } from './middleware/request';
import { readConfig, type ContextEnv } from './infrastructure/config';
function fail<C extends Code>(c: Context<ContextEnv>, code: C) {
  const status: (typeof errors)[C][0] = errors[code][0];
  const message = errors[code][1];
  c.set('code', code);
  return c.json(
    failure.parse({ success: false, error: { code, message }, requestId: c.get('requestId') }),
    status,
  );
}
const response = (schema: z.ZodType, description: string) => ({
  description,
  headers: {
    'X-Request-Id': { required: true, schema: { type: 'string' as const, format: 'uuid' } },
    'Cache-Control': { required: true, schema: { type: 'string' as const, enum: ['no-store'] } },
  },
  content: { 'application/json': { schema } },
});
const base = {
  method: 'get' as const,
  security: [],
  description:
    'Owner: infrastructure. Public, no authorization or input. Read only. Tests: tests/integration/api.test.ts',
};
export function createApp(local = false) {
  const app = new OpenAPIHono<ContextEnv>({
    defaultHook: (result, c) => {
      if (!result.success) return fail(c, 'VALIDATION_ERROR');
    },
  });
  app.use('*', requestId, requestLogger, securityHeaders, async (c, next) => {
    const config = readConfig(c.env);
    c.set('level', config.level);
    if (local && config.environment === 'production') return fail(c, 'NOT_FOUND');
    await next();
  });
  app.notFound((c) => fail(c, 'NOT_FOUND'));

  app.onError((_, c) => fail(c, 'INTERNAL_ERROR'));
  app.openapi(
    createRoute({
      ...base,
      path: HEALTH,
      responses: {
        200: response(live, '存活，不查询数据库'),
        500: response(failure, '配置或内部错误'),
      },
    }),
    (c) => c.json(live.parse({ success: true, data: { status: 'ok' } }), 200),
  );
  if (local) {
    app.openapi(
      createRoute({
        ...base,
        path: HEALTH + '/ready',
        responses: {
          200: response(ready, '数据库可读'),
          503: response(failure, '数据库不可用'),
          500: response(failure, '配置或内部错误'),
        },
      }),
      async (c) => {
        try {
          if ((await c.env.DB.prepare('SELECT 1 AS ok;').first<number>('ok')) === 1)
            return c.json(ready.parse({ success: true, data: { status: 'ready' } }), 200);
        } catch {
          /* 数据库异常仅通过安全错误码记录 */
        }
        return fail(c, 'SERVICE_UNAVAILABLE');
      },
    );
    app.doc31('/api/v1/openapi.json', {
      openapi: '3.1.0',
      info: { title: 'GCT', version: '1.0.0' },
    });
  }
  return app;
}
