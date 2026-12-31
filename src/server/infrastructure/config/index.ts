import { z } from 'zod';
export interface Bindings {
  APP_ENV: string;
  LOG_LEVEL?: string;
  DB: D1Database;
}
const config = z.object({
  APP_ENV: z.enum(['development', 'test', 'production']),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).optional(),
});
export function readConfig(env: unknown) {
  const { APP_ENV, LOG_LEVEL } = config.parse(env);
  return {
    environment: APP_ENV,
    level: LOG_LEVEL ?? (APP_ENV === 'production' ? 'info' : 'debug'),
  };
}
export type ContextEnv = {
  Bindings: Bindings;
  Variables: {
    requestId: string;
    code: import('../../../shared/contracts/http').Code;
    level: ReturnType<typeof readConfig>['level'];
  };
};
