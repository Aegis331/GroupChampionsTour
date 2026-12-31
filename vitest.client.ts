import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['tests/client/**/*.test.tsx'],
    environment: 'jsdom',
    coverage: { provider: 'v8', reportsDirectory: 'coverage/client', reporter: ['text', 'html'] },
  },
});
