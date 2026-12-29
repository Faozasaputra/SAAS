/// <reference types="vitest/config" />
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendTarget = env.VITE_BACKEND_ORIGIN || 'http://127.0.0.1:5000';
  const devPort = Number(env.VITE_DEV_PORT || 5173);

  return {
    plugins: [react()],
    resolve: {
      dedupe: ['react', 'react-dom', 'three'],
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      host: '127.0.0.1',
      port: devPort,
      strictPort: true,
      proxy: {
        '/api': {
          target: backendTarget,
          changeOrigin: false,
          secure: false,
        },
        '/healthz': {
          target: backendTarget,
          changeOrigin: false,
          secure: false,
        },
      },
    },
    preview: {
      host: '127.0.0.1',
      port: 4173,
      proxy: {
        '/api': {
          target: backendTarget,
          changeOrigin: false,
          secure: false,
        },
        '/healthz': {
          target: backendTarget,
          changeOrigin: false,
          secure: false,
        },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      chunkSizeWarningLimit: 750,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (
              id.includes('@react-three') ||
              id.includes('three-stdlib') ||
              id.includes('its-fine') ||
              id.includes('react-reconciler')
            ) {
              return 'vendor-r3f';
            }
            if (id.includes('/three/') || id.includes('\\three\\')) return 'vendor-three';
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
            if (id.includes('@tanstack') || id.includes('axios') || id.includes('zustand')) return 'vendor-state';
            if (id.includes('motion') || id.includes('framer-motion')) return 'vendor-motion';
            return 'vendor-react';
          },
        },
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: true,
      testTimeout: 15000,
      include: ['src/**/*.{test,spec}.{ts,tsx}'],
    },
  };
});
