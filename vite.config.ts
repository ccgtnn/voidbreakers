import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  base: '/voidbreakers/',
  plugins: [vue()],
  test: { maxWorkers: 2 },
});
