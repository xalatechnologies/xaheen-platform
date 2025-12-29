import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

/**
 * Vite config for Web Mode
 * 
 * Builds just the renderer for browser deployment.
 * Usage: npm run dev:web or npm run build:web
 */
export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  
  plugins: [react()],
  
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src/renderer'),
      '@shared': resolve(__dirname, 'src/shared'),
      '@features': resolve(__dirname, 'src/renderer/features'),
      '@components': resolve(__dirname, 'src/renderer/shared/components'),
      '@hooks': resolve(__dirname, 'src/renderer/shared/hooks'),
      '@lib': resolve(__dirname, 'src/renderer/shared/lib')
    }
  },
  
  server: {
    port: 5174,
    host: true,
    // Proxy API calls to FastAPI
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:8000',
        ws: true,
      },
    },
  },
  
  build: {
    outDir: resolve(__dirname, 'dist-web'),
    emptyOutDir: true,
  },
  
  define: {
    // Ensure we're in web mode
    'import.meta.env.VITE_WEB_MODE': JSON.stringify('true'),
  },
});
