import { defineConfig } from 'vitest/config';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      main: './src/server/index.ts',
      miniflare: {
        compatibilityDate: '2026-12-17',
        d1Databases: ['DB'],
        bindings: {
          APP_ENV: 'test',
          MIGRATIONS: await readD1Migrations('tests/fixtures/migrations'),
        },
      },
    }),
  ],
  test: { include: ['tests/integration/**/*.test.ts'] },
}));
