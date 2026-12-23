import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import type { User } from '@template/db/generated/client/client';
import { cleanupTouchedTables, createUser } from '@template/db/test';
import { meRouter } from '#/modules/me';
import type { meCreateTokenRoute } from '#/modules/me/routes/meCreateToken';
import { createTestApp } from '#tests/createTestApp';
import { parseSuccessBody, post } from '#tests/utils/request';

type CreateTokenResponse = z.infer<typeof meCreateTokenRoute.responseSchema>;

describe('POST /me/tokens', () => {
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

  it('creates and stores a user token with its expiry, and returns the raw key', async () => {
    const expiresAt = new Date(Date.now() + 86400000).toISOString();
    const response = await fetch(
      post('/api/v1/me/tokens', { name: 'My API Key', role: 'owner', expiresAt }),
    );
    const { data } = await parseSuccessBody<CreateTokenResponse>(response);

    expect(response.status).toBe(201);
    expect(data.name).toBe('My API Key');
    expect(data.ownerModel).toBe('User');
    expect(data.userId).toBe(user.id);
    expect(data.key!.length).toBeGreaterThan(20);
    expect(data.keyPrefix).toBe(data.key!.slice(0, data.keyPrefix.length));
    expect(new Date(data.expiresAt!).toISOString()).toBe(expiresAt);

    const stored = await db.token.findUniqueOrThrow({ where: { id: data.id } });
    expect(stored.name).toBe('My API Key');
    expect(stored.keyHash).toBeDefined();
  });
});
