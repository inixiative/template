import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import type { User } from '@template/db/generated/client/client';
import { Role } from '@template/db/generated/client/enums';
import { cleanupTouchedTables, createSpaceUser, createUser } from '@template/db/test';
import { keyBy } from 'es-toolkit';
import { meRouter } from '#/modules/me';
import type { meReadManySpacesRoute } from '#/modules/me/routes/meReadManySpaces';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

type ReadManySpacesResponse = z.infer<typeof meReadManySpacesRoute.responseSchema>[];

describe('GET /me/spaces', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;

  beforeEach(async () => {
    const { entity } = await createUser();
    user = entity;

    const harness = createTestApp({
      mockUser: user,
      mount: [(app) => app.route('/api/v1/me', meRouter)],
    });
    fetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it("returns the user's spaces across organizations, each with their member row, and nobody else's", async () => {
    const { context: first } = await createSpaceUser({ role: Role.admin }, { user });
    const { context: second } = await createSpaceUser({ role: Role.member }, { user });
    await createSpaceUser({});

    const response = await fetch(get('/api/v1/me/spaces'));
    const { data, pagination } = await parseSuccessBody<ReadManySpacesResponse>(response);

    expect(response.status).toBe(200);
    expect(pagination!.total).toBe(2);
    expect(keyBy(data, (item) => item.id)).toMatchObject({
      [first.space!.id]: {
        organization: { id: first.organization!.id },
        spaceUser: { role: 'admin', userId: user.id },
      },
      [second.space!.id]: {
        organization: { id: second.organization!.id },
        spaceUser: { role: 'member', userId: user.id },
      },
    });
  });
});
