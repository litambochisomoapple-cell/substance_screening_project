import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The dev server proxies /api and /socket.io to the backend, so the browser
// talks to one origin (no CORS issues). Change BACKEND if the API runs elsewhere.
const BACKEND = process.env.BACKEND_URL || 'http://localhost:5000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': BACKEND,
      '/socket.io': { target: BACKEND, ws: true },
    },
  },
  build: {
    // Split big libraries into their own long-cached files so pages that
    // don't need maps or charts never download them.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('leaflet')) return 'maps';
          if (/recharts|d3-|victory-vendor|react-smooth|lodash|decimal\.js/.test(id)) return 'charts';
          if (id.includes('socket.io') || id.includes('engine.io')) return 'realtime';
          return 'vendor'; // react, router, react-query, icons: small and needed on every page
        },
      },
    },
  },
});
