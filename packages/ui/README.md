# Invitation preview

From a prepared checkout with the SDK, Prisma client and bundled icons generated, run `bun run ladle`. Open the printed loopback URL, choose **Invitation → Members**, then press Enter on **Invite member**. Use Ladle’s light and dark switch and **Preview space theme** to check the portal. The space color is a sample. No tenant or account is loaded. Submitting a valid address holds the dialog in its saving state until reload and sends nothing.

For a static catalog run `bun run ladle:build`. For Chromium, install the matching browser once from `packages/ui` with `bunx playwright install chromium`. Stop the interactive server, then run `bun run test:browser:stories` from the root. It builds Ladle and serves that build on the worktree’s registered HTTP port. Failure screenshots and traces stay in `tmp/playwright/stories`. This opt-in suite works independently of Playwright MCP and the application servers.

In Chromium, Escape, Cancel and Close restore focus to the opener. A backdrop click dismisses the dialog and leaves focus on the document body. The story preserves the component's behavior so a future focus change can be checked here.

## Catalog tooling

Ladle runs only in development and in the story browser suite. The web app and Ladle share Vite 8 through the root Bun resolution. Ladle 5.1.1 declares Vite 6. When upgrading either tool, check a cold start, a live story edit and the static Chromium suite. Remove the resolution once Ladle accepts the workspace Vite range.

Playwright runs the catalog tests in `packages/ui/tests/browser/`. The Bun test helpers in `packages/ui/src/test/` include actor fixtures, mock API responses and the page harness. The authenticated app suite belongs in `tests/e2e/` at the repository root.

## Adding a story

Add a named export in `packages/ui/src/stories/<domain>/<Name>.stories.tsx` and an interaction test in `packages/ui/tests/browser/<name>.story.pw.ts`. Pick a distinct filename and use the story ID in Ladle’s URL. The shared provider loads shared app styles, icons and a fresh query client for each story. The fixture checks the generated manifest, waits for the target, and fails on uncaught page errors or unexpected external or API requests. No registration step is needed.

```ts
import { expect } from '@playwright/test';
import { test } from './story';

test('opens the invitation', async ({ page, openStory }) => {
  const opener = page.getByRole('button', { name: 'Invite member' });
  await openStory('invitation--members', opener, 'dark');
  await opener.press('Enter');
  await expect(page.getByLabel('Email Address')).toBeFocused();
});
```

Keep story inputs synthetic. Use `withPage` in Bun for SDK responses and permission-dependent actions. Use separate authenticated app tests for actual delivery between users, navigation and persistence. A catalog screenshot or an automated accessibility scan cannot verify those behaviors or screen reader output.
