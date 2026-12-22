import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  // Browsers from spring 2023 on. The styles are rewritten for the ones that don't know light-dark() yet.
  build: { target: 'es2022', cssTarget: ['chrome111', 'firefox114', 'safari16.4'], assetsInlineLimit: 0 },
});
