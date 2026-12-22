import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { type Browser, chromium } from 'playwright';
import { navConfig as adminNavConfig } from '../../apps/admin/app/config/nav';
import { navConfig as superadminNavConfig } from '../../apps/superadmin/app/config/nav';
import { navConfig as webNavConfig } from '../../apps/web/app/config/nav';
import { accountSeeds, PRIME_USER_PASSWORD } from '../../packages/db/prisma/seeds/account.seed';
import { organizationSeeds } from '../../packages/db/prisma/seeds/organization.seed';
import { spaceSeeds } from '../../packages/db/prisma/seeds/space.seed';
import { userSeeds } from '../../packages/db/prisma/seeds/user.seed';
import {
  createAccount,
  createIntegrationFamily,
  createOrganizationUser,
  createProject,
  createSpaceUser,
  createUser,
} from '../../packages/db/src/test';
import { flattenNavPaths } from '../flattenNavPaths';
import { serveBuiltApp } from './serveBuiltApp';
import { startSeededApi } from './startSeededApi';

const APPS = {
  web: { url: process.env.WEB_URL, navConfig: webNavConfig },
  admin: { url: process.env.ADMIN_URL, navConfig: adminNavConfig },
  superadmin: { url: process.env.SUPERADMIN_URL, navConfig: superadminNavConfig },
};

const [{ id: organizationId }] = organizationSeeds.records;
const [{ id: spaceId }] = spaceSeeds.records;

const SEARCH_BY_CONTEXT = {
  user: '',
  organization: `?org=${organizationId}`,
  space: `?space=${spaceId}`,
};

const SESSIONS = (['web', 'admin', 'superadmin'] as const).flatMap((app) =>
  (['user', 'organization', 'space'] as const)
    .filter((context) => APPS[app].navConfig[context].length > 0)
    .map((context) => [app, context] as const),
);

// why: the sidebar hides these too, because each acts on a space or an organization
const REFUSED = {
  user: ['/settings/authProviders', '/settings/update', '/settings/transfer'],
  organization: ['/settings/update', '/settings/transfer'],
  space: [],
};

let api: Awaited<ReturnType<typeof startSeededApi>>;
let servers: ReturnType<typeof serveBuiltApp>[];
let browser: Browser;
let recordIdByPathPrefix: Record<string, string>;

beforeAll(async () => {
  api = await startSeededApi();
  const owner = { ownerModel: 'Organization', organizationId } as const;
  recordIdByPathPrefix = {
    '/projects': (await createProject(owner)).entity.id,
    '/settings/integrations/families': (await createIntegrationFamily(owner)).entity.id,
  };

  const hosts = Object.entries(APPS).map(([app, { url }]) => {
    const server = serveBuiltApp(app);
    return { server, rule: `MAP ${new URL(url ?? '').host} localhost:${server.port}` };
  });
  servers = hosts.map(({ server }) => server);
  // why: every other address leads to this test's API, so a running dev stack is never touched
  const hostRules = [...hosts.map(({ rule }) => rule), `MAP * localhost:${api.port}`].join(', ');
  browser = await chromium.launch({ args: [`--host-resolver-rules=${hostRules}`] });
}, 60_000);

afterAll(async () => {
  await browser?.close();
  for (const server of servers ?? []) server.stop(true);
  await api?.stop();
});

const createOwner = async () => {
  const { entity: user } = await createUser();
  await createAccount({
    userId: user.id,
    accountId: user.id,
    password: accountSeeds.records[0].password,
  });
  await createOrganizationUser({ userId: user.id, organizationId, role: 'owner' });
  await createSpaceUser({ userId: user.id, organizationId, spaceId, role: 'owner' });
  return user.email;
};

const withRecordId = (path: string) =>
  path.replace(/^(.*)\/:id/, (_, prefix: string) => `${prefix}/${recordIdByPathPrefix[prefix]}`);

describe('the documented logins', () => {
  it.each(userSeeds.records.map(({ email }) => email))('%s signs in', async (email) => {
    const response = await fetch(`http://localhost:${api.port}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: `${process.env.WEB_URL}` },
      body: JSON.stringify({ email, password: PRIME_USER_PASSWORD }),
    });
    expect(response.status).toBe(200);
  });
});

describe('every page in the navigation opens', () => {
  it.concurrent.each(SESSIONS)(
    '%s, %s context',
    async (app, context) => {
      const { url, navConfig } = APPS[app];
      const page = await browser.newPage();
      const problems: string[] = [];
      const refused: string[] = [];
      let path = '/login';
      page.on('pageerror', (error) => problems.push(`${path}: ${error.message}`));
      page.on('response', (response) => {
        if (response.status() >= 400)
          problems.push(`${path}: ${response.status()} ${response.url()}`);
      });

      await page.goto(`${url}/login`);
      await page
        .locator('input[type=email]')
        .fill(app === 'superadmin' ? 'super@inixiative.com' : await createOwner());
      await page.locator('input[type=password]').fill(PRIME_USER_PASSWORD);
      await page.locator('button[type=submit]').click();
      await page.waitForURL(`${url}/dashboard**`);

      for (const navPath of new Set(flattenNavPaths(navConfig[context]))) {
        path = withRecordId(navPath);
        const asked = new URL(`${url}${path}${SEARCH_BY_CONTEXT[context]}`);
        await page.goto(asked.href, { waitUntil: 'networkidle' });
        const landed = new URL(page.url());
        const keptContext = [...asked.searchParams].every(
          ([key, value]) => landed.searchParams.get(key) === value,
        );
        if (!landed.pathname.startsWith(path) || !keptContext)
          problems.push(`${path}: sent to ${landed.pathname}${landed.search}`);
        const crash = page.locator('[role=alert]').first();
        if (await crash.isVisible()) problems.push(`${path}: ${await crash.innerText()}`);
        if (await page.getByText('Page not found').isVisible())
          problems.push(`${path}: no such page`);
        if (await page.getByText('Access denied').isVisible()) refused.push(path);
      }
      await page.close();

      expect(problems).toEqual([]);
      expect(refused).toEqual(app === 'superadmin' ? [] : REFUSED[context]);
    },
    120_000,
  );
});
