import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import type { Organization, User } from '@template/db/generated/client/client';
import { PlatformRole } from '@template/db/generated/client/enums';
import { cleanupTouchedTables, createOrganization, createUser } from '@template/db/test';
import type { adminOrganizationReadManyRoute } from '#/modules/organization/routes/adminOrganizationReadMany';
import { adminRouter } from '#/routes/admin';
import { createTestApp } from '#tests/createTestApp';
import { get, parseErrorBody, parseSuccessBody } from '#tests/utils/request';

type ReadManyResponse = z.infer<typeof adminOrganizationReadManyRoute.responseSchema>[];

describe('GET /api/admin/organization', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let superadmin: User;
  let orgA: Organization;

  beforeEach(async () => {
    const { entity: sa } = await createUser({ platformRole: PlatformRole.superadmin });
    superadmin = sa;

    const { entity: a } = await createOrganization({ name: 'Apple Inc' });
    orgA = a;

    await createOrganization({ name: 'Banana Corp' });
    await createOrganization({ name: 'Cherry LLC' });

    const harness = createTestApp({
      mockUser: superadmin,
      mount: [(app) => app.route('/api/admin', adminRouter)],
    });
    fetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('sorts by name ascending', async () => {
    const response = await fetch(get('/api/admin/organization?orderBy=name:asc'));
    const { data } = await parseSuccessBody<ReadManyResponse>(response);

    expect(response.status).toBe(200);
    const names = data.map((org) => org.name);
    const sortedNames = [...names].sort();
    expect(names).toEqual(sortedNames);
  });

  it('filters by name field search', async () => {
    const response = await fetch(get('/api/admin/organization?searchFields[name]=Apple'));
    const { data } = await parseSuccessBody<ReadManyResponse>(response);

    expect(response.status).toBe(200);
    expect(data.length).toBeGreaterThan(0);
    expect(data.every((org) => org.name.includes('Apple'))).toBe(true);
  });

  it('field search is case-sensitive', async () => {
    const response = await fetch(get('/api/admin/organization?searchFields[name]=apple'));
    const { data } = await parseSuccessBody<ReadManyResponse>(response);

    expect(response.status).toBe(200);
    expect(data.some((org) => org.id === orgA.id)).toBe(false);
  });

  it('rejects invalid searchFields (not a valid db field)', async () => {
    const response = await fetch(get('/api/admin/organization?searchFields[invalidField]=test'));

    expect(response.status).toBe(400);
    const { message } = await parseErrorBody(response);
    expect(message).toContain('does not exist on Organization');
  });
});
