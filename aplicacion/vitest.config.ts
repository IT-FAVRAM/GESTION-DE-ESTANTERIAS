import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['lib/**/*.test.ts', 'domain/**/*.test.ts'],
  },
  esbuild: {
    target: 'es2022',
  },
});


