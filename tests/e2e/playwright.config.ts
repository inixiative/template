/**
 * @atlas
 * @kind config
 * @partOf primitive:ui
 * @uses none
 */
import type { PlaywrightTestConfig } from '@playwright/test';
import { testEnvironment } from './testEnvironment';

const { WEB_URL, API_URL } = testEnvironment();

// biome-ignore lint/style/noDefaultExport: Playwright loads the default configuration export.
export default {
  testMatch: '**/*.app.pw.ts',
  outputDir: '../../tmp/playwright/authenticated',
  use: { baseURL: WEB_URL, viewport: { width: 1560, height: 990 } },
  webServer: [
    {
      command: 'cd ../../apps/api && exec bun --no-env-file src/index.ts',
      url: `${API_URL}/health`,
    },
    {
      command: 'cd ../../apps/web && exec node_modules/.bin/vite --strictPort',
      env: { NODE_ENV: 'development', VITE_API_URL: API_URL, VITE_WEB_URL: WEB_URL },
      url: WEB_URL,
    },
  ],
} satisfies PlaywrightTestConfig;
