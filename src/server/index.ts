import { createApp } from './app';
import type { Bindings } from './infrastructure/config';
const local = createApp(true);
const production = createApp();
export default {
  fetch(request: Request, env: Bindings, ctx: ExecutionContext) {
    return (env.APP_ENV === 'development' || env.APP_ENV === 'test' ? local : production).fetch(
      request,
      env,
      ctx,
    );
  },
} satisfies ExportedHandler<Bindings>;
