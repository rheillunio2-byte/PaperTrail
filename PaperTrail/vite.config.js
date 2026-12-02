import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// In development, serve /api/assistant from the same code Vercel runs, so the assistant works with plain `npm run dev`.
// Server-side variables (ANTHROPIC_API_KEY, ...) are read from .env.local and never reach the browser bundle
// (only variables prefixed VITE_ are exposed to client code).
function devApi(mode) {
  return {
    name: 'papertrail-dev-api',
    configureServer(server) {
      const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') };
      server.middlewares.use('/api/assistant', async (req, res) => {
        const { createNodeHandler } = await import('./api/_lib/node-adapter.js');
        return createNodeHandler(() => env)(req, res);
      });
    },
  };
}

export default defineConfig(({ mode }) => ({ plugins: [react(), devApi(mode)] }));
