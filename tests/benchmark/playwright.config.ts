import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [
    ['html', { outputFolder: 'test-results/benchmark-html' }],
    ['json', { outputFile: 'test-results/benchmark-results.json' }],
    ['line']
  ],
  use: {
    baseURL: 'http://127.0.0.1:3750',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    extraHTTPHeaders: {
      'x-walker-token': 'e0bf6a9a85bbfde3fb52c83c4a82ab3e36a8606ca801b832539e334897fa67b9'
    }
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] }
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] }
    }
  ],
  webServer: {
    command: 'node ../../control_center/server.js',
    url: 'http://127.0.0.1:3750/api/status',
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
    env: {
      WALKER_WORKSPACE_ROOT: process.cwd() + '/../..'
    }
  },
  timeout: 120000,
  expect: {
    timeout: 10000
  }
});