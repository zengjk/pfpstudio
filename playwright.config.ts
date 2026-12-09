import { defineConfig, devices } from '@playwright/test';

const production = process.env.PFP_E2E_BUILD === '1';
const branded = process.env.PFP_E2E_BRANDED === '1';
const target = (production ? 'production' : 'development') +
  (process.env.VITE_PFP_MODEL === 'quantized' ? '-quantized' : '');
const url = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './tests/browser',
  timeout: 60_000,
  outputDir: `test-results/${target}`,
  reporter: [['list'], ['html', { outputFolder: `playwright-report/${target}`, open: 'never' }]],
  use: { baseURL: url },
  webServer: {
    command: production ? 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort'
      : 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    url,
    timeout: 120_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-webkit', use: { ...devices['iPhone 13'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
    ...(branded ? [
      { name: 'google-chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
      { name: 'microsoft-edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    ] : []),
  ],
});
