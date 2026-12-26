import { defineConfig } from 'vitest/config';

const databaseProject = {
  environment: 'node',
  setupFiles: ['src/tests/setup/env.setup.ts'],
  fileParallelism: false,
  hookTimeout: 180_000,
  testTimeout: 30_000,
  teardownTimeout: 30_000,
} as const;

export default defineConfig({
  test: {
    clearMocks: true,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    passWithNoTests: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportsDirectory: 'coverage',
      reportOnFailure: true,
      thresholds: {
        statements: 90,
        branches: 85,
        functions: 90,
        lines: 90,
      },
      include: ['src/**/*.ts'],
      exclude: [
        'src/tests/**',
        'src/server.ts',
        'src/types/**',
        'src/**/*.d.ts',
        'src/**/index.ts',
      ],
    },
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['src/tests/unit/**/*.test.ts'],
          setupFiles: ['src/tests/setup/env.setup.ts'],
          hookTimeout: 30_000,
          testTimeout: 30_000,
        },
      },
      {
        test: {
          ...databaseProject,
          name: 'integration',
          include: ['src/tests/integration/**/*.test.ts'],
          globalSetup: ['src/tests/setup/global-setup.integration.ts'],
          setupFiles: [
            ...databaseProject.setupFiles,
            'src/tests/setup/db.setup.integration.ts',
          ],
        },
      },
      {
        test: {
          ...databaseProject,
          name: 'api',
          include: ['src/tests/api/**/*.test.ts'],
          globalSetup: ['src/tests/setup/global-setup.api.ts'],
          setupFiles: [...databaseProject.setupFiles, 'src/tests/setup/db.setup.api.ts'],
        },
      },
    ],
  },
});
