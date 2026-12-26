import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: false,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    // Avoid bulk-deleting existing assets (sandbox safe-delete guard), overwrite in place.
    emptyOutDir: false,
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/three/') ||
            id.includes('@react-three/') ||
            id.includes('three-stdlib') ||
            id.includes('troika') ||
            id.includes('maath') ||
            id.includes('meshline') ||
            id.includes('camera-controls') ||
            id.includes('suspend-react')
          ) {
            return 'three';
          }
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('react-router') ||
            id.includes('framer-motion') ||
            id.includes('scheduler')
          ) {
            return 'vendor';
          }
          return undefined;
        },
      },
    },
  },
});
