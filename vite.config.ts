import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  // @php-wasm/web-8-3 loads its wasm/so assets through new URL(..., import.meta.url)
  assetsInclude: [/\.dat$/, /\.so$/, /\.la$/],
  optimizeDeps: { exclude: ['@php-wasm/web-8-3'] },
  build: { target: 'es2022' },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 20000,
  },
});
