/**
 * @atlas
 * @kind config
 * @partOf primitive:ui
 */
import { defineConfig } from '@playwright/test';

const port = process.env.LADLE_PORT;
if (!port) throw new Error('Run bun run test:browser:stories to use this checkout’s port.');
const baseURL = `http://127.0.0.1:${port}`;

// biome-ignore lint/style/noDefaultExport: Playwright loads the default configuration export.
export default defineConfig({
  testDir: './tests/browser',
  testMatch: '**/*.story.pw.ts',
  outputDir: '../../tmp/playwright/stories',
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command:
      'bun run ladle:build && vite preview --outDir dist/ladle --host 127.0.0.1 --strictPort --port ' +
      port,
    url: `${baseURL}/meta.json`,
    reuseExistingServer: false,
  },
});
