import { defineConfig } from '@playwright/test';
export default defineConfig({
  timeout: 35_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  outputDir: 'test-results',
  preserveOutput: 'never',
  reporter: [['./scripts/safe-playwright-reporter.ts']],
  use: { trace: 'off', screenshot: 'off', video: 'off' },
  projects: [
    { name: 'public', testDir: './tests/public', testMatch: '**/*.spec.ts' },
    { name: 'contract', testDir: './tests/contract', testMatch: '**/*.test.ts' },
    { name: 'upgrade', testDir: './tests/upgrade', testMatch: '**/*.spec.ts' },
    { name: 'release', testDir: './tests/release', testMatch: '**/*.spec.ts' },
    { name: 'performance', testDir: './tests/e2e', testMatch: '**/*performance.spec.ts' },
    { name: 'e2e', testDir: './tests/e2e', testMatch: '**/*.spec.ts', testIgnore: '**/*performance.spec.ts' },
  ],
});
