import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'client', plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  server: { port: 5178, strictPort: true, proxy: { '/api': 'http://localhost:3001', '/media': 'http://localhost:3001' } },
});
