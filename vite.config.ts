import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';
const local = {
  host: 'localhost',
  port: 5173,
  strictPort: true,
  headers: {
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex,nofollow',
  },
};
export default defineConfig({
  plugins: [
    react(),
    cloudflare({
      remoteBindings: false,
      persistState: process.env.GCT_SMOKE ? false : { path: '.wrangler/state' },
    }),
  ],
  server: local,
  preview: { host: 'localhost', port: 5173, strictPort: true },
});
