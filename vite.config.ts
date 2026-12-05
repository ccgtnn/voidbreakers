import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  base: '/voidbreakers/',
  plugins: [vue()],
  build: { rollupOptions: { input: { game: 'index.html', effects: 'effects.html', discharge: 'priest-discharge.html' } } },
  test: { maxWorkers: 2 },
});
