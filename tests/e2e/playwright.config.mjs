export default {
  testDir: '.',
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: process.env.WALKER_BASE_URL || 'http://127.0.0.1:3750',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  projects: [
    { name: 'desktop-fhd', use: { viewport: { width: 1920, height: 1080 } } },
    { name: 'laptop-hd', use: { viewport: { width: 1366, height: 768 } } },
    { name: 'compact', use: { viewport: { width: 1024, height: 768 } } }
  ]
};
