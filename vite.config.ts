import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  base: '/voidbreakers/',
  plugins: [vue()],
  build: { rollupOptions: { input: { game: 'index.html', effects: 'effects.html' } } },
  test: { maxWorkers: 2 },
});
