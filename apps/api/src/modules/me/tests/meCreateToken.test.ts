import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import { db } from '@template/db';
import type { User } from '@template/db/generated/client/client';
import { cleanupTouchedTables, createUser } from '@template/db/test';
import { meRouter } from '#/modules/me';
import type { meCreateTokenRoute } from '#/modules/me/routes/meCreateToken';
import { createTestApp } from '#tests/createTestApp';
import { parseSuccessBody, post } from '#tests/utils/request';

type CreateTokenResponse = z.infer<typeof meCreateTokenRoute.responseSchema>;

describe('POST /me/tokens', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let user: User;

  beforeEach(async () => {
    const { entity } = await createUser();
    user = entity;

    const harness = createTestApp({
      mockUser: user,
      mount: [(app) => app.route('/api/v1/me', meRouter)],
    });
    fetch = harness.fetch;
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

  it('resolves { relativeMs } against server time and treats null as never expires', async () => {
    const duration = 7 * 86_400_000;
    const before = Date.now();
    const relativeRes = await fetch(
      post('/api/v1/me/tokens', {
        name: 'Relative Token',
        role: 'owner',
        expiresAt: { relativeMs: duration },
      }),
    );
    const after = Date.now();
    expect(relativeRes.status).toBe(201);
    const { data: relativeToken } = await parseSuccessBody<CreateTokenResponse>(relativeRes);
    const relativeTs = new Date(relativeToken.expiresAt ?? '').getTime();
    expect(relativeTs).toBeGreaterThanOrEqual(before + duration);
    expect(relativeTs).toBeLessThanOrEqual(after + duration);

    const neverRes = await fetch(
      post('/api/v1/me/tokens', {
        name: 'Never Token',
        role: 'owner',
        expiresAt: null,
      }),
    );
    expect(neverRes.status).toBe(201);
    const { data: neverToken } = await parseSuccessBody<CreateTokenResponse>(neverRes);
    expect(neverToken.expiresAt).toBeNull();

    const invalidRes = await fetch(
      post('/api/v1/me/tokens', {
        name: 'Bad Token',
        role: 'owner',
        expiresAt: { relativeMs: 0 },
      }),
    );
    expect(invalidRes.status).toBe(422);
  });
});
