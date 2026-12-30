import { defineConfig } from '@playwright/test'

// Browser tests for Scouting, against `vite dev` with its own throwaway local database (e2e/serve.mjs).
// Locally they use the Chrome that's installed; CI installs Playwright's own (npx playwright install chromium).
// Two runs can go side by side, each with its own port, database and Vite cache:
//   E2E_PORT=5198 npx playwright test operations
const PORT = process.env.E2E_PORT ?? '5199'

export default defineConfig({
  testDir: 'e2e',
  // One server, whose database goes back to the start before each test (e2e/people.ts), so they take turns.
  workers: 1,
  timeout: 45_000,
  reporter: process.env.CI ? 'github' : 'line',
  use: { baseURL: `http://localhost:${PORT}`, channel: process.env.CI ? undefined : 'chrome', trace: 'retain-on-failure', screenshot: 'only-on-failure', viewport: { width: 1360, height: 900 }, timezoneId: 'America/New_York' },
  outputDir: `test-results/${PORT}`,
  webServer: { command: 'node e2e/serve.mjs', env: { PORT }, url: `http://localhost:${PORT}/api/content/events`, timeout: 120_000, reuseExistingServer: false },
})
