import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The example imports the package by its name: its sources here, or, in the `published` workflow,
// the built entry of the package as npm serves it.
const published = process.env.PUBLISHED_PACKAGE;

export default defineConfig({
  resolve: {
    alias: {
      '@xiphub/xipdrive-ai-sdk':
        published ?? fileURLToPath(new URL('./src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['src/**/*.spec.ts'],
    globals: true,
    environment: 'node',
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    // Each spec file starts with no credential in its environment.
    setupFiles: ['src/testing/strip.ts'],
  },
});
