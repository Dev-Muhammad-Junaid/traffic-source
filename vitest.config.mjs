import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  // Components are JSX in .js files, as Next.js allows; let tests import them.
  esbuild: { loader: 'jsx', include: /src\/.*\.js$/, exclude: [], jsx: 'automatic' },
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    env: { APP_ENCRYPTION_KEY: '0'.repeat(64), JWT_SECRET: 'test-secret' },
  },
});
