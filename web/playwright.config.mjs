import { defineConfig } from '@playwright/test'

const port = '18421'
const baseURL = 'http://127.0.0.1:' + port
if (!process.env.MAGYARUL_TEST_DATA) throw Error('Use make e2e to isolate test storage.')

export default defineConfig({
  globalSetup:'./e2e/session.mjs',
  testDir: './e2e',
  workers: 1,
  reporter: 'list',
  use: { baseURL, storageState:process.env.MAGYARUL_TEST_DATA+'/fixture.json', serviceWorkers: 'block' },
  projects: ['chromium', 'firefox'].map(browserName => ({
    name: browserName, use: { browserName },
  })),
  webServer: {
    command: 'cd .. && .venv/bin/python -m api',
    url: baseURL + '/health',
    env: { MAGYARUL_PORT: port, MAGYARUL_DATA_DIR: process.env.MAGYARUL_TEST_DATA },
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 3000 },
  },
})
