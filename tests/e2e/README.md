# Authenticated email builder

Run `bash tests/e2e/run.sh` from the root of a prepared worktree. Use a checkout with its own schema, generated SDK, icons, PostgreSQL and Redis ready. For the first Chromium install, run `bunx playwright install chromium` in `packages/ui`. The suite uses that package’s Playwright dependency.

The launcher resolves the worktree ports and starts the web app and API for the test. Keep those ports free. Each test seeds a new synthetic user and owned templates in the worktree’s **test database**. The next regular database test run clears those rows. Run this suite separately from full checks on the same slot because they reset that database. The browser signs in through the login form. The test holds one real preview response during a tenant switch. Only an explicit save updates the template. No email is sent.

Type-check the Playwright files and the Bun seed with `bunx tsc -p tests/e2e` and `bunx tsc -p tests/e2e/fixtures`. The seed uses the API’s aliases and the existing database factories.
