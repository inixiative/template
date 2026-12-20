import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { db } from '@template/db';
import {
  InquiryResourceModel,
  InquiryStatus,
  InquiryType,
  PlatformRole,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createInquiry,
  createOrganization,
  createUser,
} from '@template/db/test';
import { waitFor } from '@template/shared/test/waitFor';
import {
  parseChannelKey,
  refetchQueryEvent,
  STREAM_DEFINITIONS,
  WS_CHANNELS,
} from '@template/shared/ws';
import { app } from '#/app';
import { rotateUserJwts } from '#/modules/user/services/rotateUserJwts';
import { sendToChannelLocal, sendToStreamLocal } from '#/ws/delivery';
import { websocketHandler } from '#/ws/handler';
import { meChannel } from '#/ws/meChannel';
import { pauseAndReauthorizeSubscriptions } from '#/ws/pauseAndReauthorizeSubscriptions';
import { reauthorizeOpenSubscriptions } from '#/ws/reauthorizeOpenSubscriptions';
import { clearRegistry, connectionIdsByChannel, connectionsById } from '#/ws/registry';
import { subscribeToChannel } from '#/ws/subscriptions';
import { createTestSocket, sentFrames } from '#tests/createTestSocket';
import { createBearerToken } from '#tests/utils/createBearerToken';
import { createUserJwt } from '#tests/utils/createUserJwt';

// Transport tests against the REAL app — probes are requests. Credentialed acceptance
// and spoof authority live in probe.test.ts.

const createAdminBearer = async () => {
  const { entity: superadmin } = await createUser({ platformRole: PlatformRole.superadmin });
  return (await createBearerToken(superadmin)).authorization;
};

const createTestInquiry = async (targetUserId?: string) => {
  const { entity: sourceOrganization } = await createOrganization();
  const resolvedTargetUserId = targetUserId ?? (await createUser()).entity.id;
  const { entity: inquiry } = await createInquiry({
    type: InquiryType.inviteOrganizationUser,
    status: InquiryStatus.sent,
    sourceModel: InquiryResourceModel.Organization,
    sourceOrganizationId: sourceOrganization.id,
    targetModel: InquiryResourceModel.User,
    targetUserId: resolvedTargetUserId,
    content: { organizationId: sourceOrganization.id, role: 'member' },
  });
  return inquiry;
};

describe('websocketHandler', () => {
  afterEach(async () => {
    clearRegistry();
    await cleanupTouchedTables(db);
  });

  it('open registers the connection and sends a connected frame', () => {
    const { socket, sent } = createTestSocket({ connectionId: 'c1' });
    websocketHandler.open(socket);
    expect(connectionsById.has('c1')).toBe(true);
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'connected', connectionId: 'c1' });
  });

  it('close removes the connection', () => {
    const { socket } = createTestSocket({ connectionId: 'c1' });
    websocketHandler.open(socket);
    websocketHandler.close(socket);
    expect(connectionsById.has('c1')).toBe(false);
  });

  it('subscribe indexes a probe-approved channel and confirms', async () => {
    const inquiry = await createTestInquiry();
    const channel = WS_CHANNELS.inquiryRead.name(inquiry.id);
    const authorization = await createAdminBearer();

    const { socket, sent } = createTestSocket({ connectionId: 'c1', headers: { authorization } });
    websocketHandler.open(socket);
    await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));
    expect([...(connectionIdsByChannel.get(channel) ?? [])]).toEqual(['c1']);
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'subscribed', channel });
  });

  it("a /me channel is filed under the subscriber's user and confirmed by its own name", async () => {
    const { entity: user } = await createUser();
    const { authorization } = await createBearerToken(user);
    const channel = WS_CHANNELS.meReadManySegmentMemberships.name();

    const { socket, sent } = createTestSocket({
      connectionId: 'c1',
      userId: user.id,
      headers: { authorization },
    });
    websocketHandler.open(socket);
    await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));
    expect([...(connectionIdsByChannel.get(meChannel(channel, user.id)) ?? [])]).toEqual(['c1']);
    expect(connectionIdsByChannel.has(channel)).toBe(false);
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'subscribed', channel });
  });

  it('rejects a subscribe from a connection without a credential', async () => {
    const inquiry = await createTestInquiry();
    const channel = WS_CHANNELS.inquiryRead.name(inquiry.id);

    const { socket, sent } = createTestSocket({ connectionId: 'c1' });
    websocketHandler.open(socket);
    await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));
    expect(connectionIdsByChannel.has(channel)).toBe(false);
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'subscribeRejected', channel });
  });

  it('rejects a subscribe to a channel outside the registry', async () => {
    const { socket, sent } = createTestSocket({ connectionId: 'c1' });
    websocketHandler.open(socket);
    await websocketHandler.message(
      socket,
      JSON.stringify({ action: 'subscribe', channel: 'nope:id:x' }),
    );
    expect(connectionIdsByChannel.has('nope:id:x')).toBe(false);
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'subscribeRejected', channel: 'nope:id:x' });
  });

  it('unsubscribe removes the channel and confirms', async () => {
    const { socket, sent } = createTestSocket({ connectionId: 'c1' });
    websocketHandler.open(socket);
    subscribeToChannel(socket, 'ch1');
    await websocketHandler.message(
      socket,
      JSON.stringify({ action: 'unsubscribe', channel: 'ch1' }),
    );
    expect(connectionIdsByChannel.has('ch1')).toBe(false);
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'unsubscribed', channel: 'ch1' });
  });

  it('ping bumps lastPing and pongs', async () => {
    const { socket, sent } = createTestSocket({ connectionId: 'c1', lastPing: 0 });
    websocketHandler.open(socket);
    await websocketHandler.message(socket, JSON.stringify({ action: 'ping' }));
    expect(socket.data.lastPing).toBeGreaterThan(0);
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'pong' });
  });

  it('answers ping even while the connection queue is blocked', async () => {
    const { socket, sent } = createTestSocket({ connectionId: 'c1' });
    websocketHandler.open(socket);
    void socket.data.queue.run(() => new Promise<void>(() => {}));

    await websocketHandler.message(socket, JSON.stringify({ action: 'ping' }));

    expect(sentFrames(sent).at(-1)).toEqual({ type: 'pong' });
  });

  it("authenticate keeps a user's token as its credential, acting for its user (/identify)", async () => {
    const { entity: user } = await createUser();
    const { authorization } = await createBearerToken(user);

    const { socket, sent } = createTestSocket({ connectionId: 'c1' });
    websocketHandler.open(socket);
    await websocketHandler.message(
      socket,
      JSON.stringify({ action: 'authenticate', headers: { authorization } }),
    );
    expect(socket.data.userId).toBe(user.id);
    expect(socket.data.headers.authorization).toBe(authorization);
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'identity', userId: user.id });
  });

  it('authenticate with a rejected token resolves to a null identity', async () => {
    const { socket, sent } = createTestSocket({ connectionId: 'c1' });
    websocketHandler.open(socket);
    await websocketHandler.message(
      socket,
      JSON.stringify({ action: 'authenticate', headers: { authorization: 'Bearer not-a-token' } }),
    );
    expect(socket.data.userId).toBeNull();
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'identity', userId: null });
  });

  it('rejects a spoof the API does not honor, keeping the previous state', async () => {
    const { entity: user } = await createUser();
    const { entity: target } = await createUser();
    const { authorization } = await createBearerToken(user);

    const { socket, sent } = createTestSocket({ connectionId: 'c1', userId: user.id });
    websocketHandler.open(socket);
    await websocketHandler.message(
      socket,
      JSON.stringify({
        action: 'authenticate',
        headers: { authorization, 'x-spoof-user-email': target.email },
      }),
    );
    expect(socket.data.userId).toBe(user.id);
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'spoofRejected' });
  });

  it('logout clears identity to anonymous', async () => {
    const { socket, sent } = createTestSocket({ connectionId: 'c1', userId: 'u1' });
    websocketHandler.open(socket);
    await websocketHandler.message(socket, JSON.stringify({ action: 'logout' }));
    expect(socket.data.userId).toBeNull();
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'identity', userId: null });
  });

  it('an authenticate resolving after close does not re-index the dead connection', async () => {
    const { entity: user } = await createUser();
    const { authorization } = await createBearerToken(user);

    const { socket } = createTestSocket({ connectionId: 'c1' });
    websocketHandler.open(socket);
    const pending = websocketHandler.message(
      socket,
      JSON.stringify({ action: 'authenticate', headers: { authorization } }),
    );
    websocketHandler.close(socket);
    await pending;

    expect(connectionsById.has('c1')).toBe(false);
  });

  it('does not register a channel authorized just before its token was revoked', async () => {
    const { entity: user } = await createUser();
    const { authorization, token } = await createBearerToken(user);
    const channel = WS_CHANNELS.meReadManySegmentMemberships.name();
    const { socket, sent } = createTestSocket({ userId: user.id, headers: { authorization } });
    websocketHandler.open(socket);
    sent.length = 0;
    const realRequest = app.request.bind(app);
    const spy = spyOn(app, 'request').mockImplementationOnce(async (input, init) => {
      const response = await realRequest(input, init);
      expect(response.ok).toBe(true);
      await db.token.update({ where: { id: token.id }, data: { isActive: false } });
      return response;
    });
    try {
      await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));
      expect(socket.data.channels.size).toBe(0);
      expect(sentFrames(sent)).toEqual([
        { type: 'error', action: 'subscribe', channel, retryable: true },
      ]);
    } finally {
      spy.mockRestore();
    }
  });

  it('coalesces missed events into one refetch after the same channel is granted again', async () => {
    const inquiry = await createTestInquiry();
    const channel = WS_CHANNELS.inquiryRead.name(inquiry.id);
    const authorization = await createAdminBearer();
    const { socket, sent } = createTestSocket({ headers: { authorization } });
    websocketHandler.open(socket);
    await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));
    sent.length = 0;
    pauseAndReauthorizeSubscriptions(null);
    sendToChannelLocal(channel, { secret: 1 });
    sendToChannelLocal(channel, { secret: 2 });
    expect(sent).toEqual([]);
    await reauthorizeOpenSubscriptions();
    expect(sentFrames(sent)).toEqual([refetchQueryEvent(parseChannelKey(channel))]);
    expect(sentFrames(sent)[0]).toMatchObject({
      category: 'query',
      action: 'refetch',
      key: parseChannelKey(channel),
    });
    expect(socket.data.channels.has(channel)).toBe(true);
  });

  it('a subscribe resolving after close does not re-index the dead connection', async () => {
    const inquiry = await createTestInquiry();
    const channel = WS_CHANNELS.inquiryRead.name(inquiry.id);
    const authorization = await createAdminBearer();

    const { socket } = createTestSocket({ connectionId: 'c1', headers: { authorization } });
    websocketHandler.open(socket);
    const pending = websocketHandler.message(
      socket,
      JSON.stringify({ action: 'subscribe', channel }),
    );
    websocketHandler.close(socket);
    await pending;

    expect(connectionsById.has('c1')).toBe(false);
    expect(connectionIdsByChannel.has(channel)).toBe(false);
  });

  it('drops a malformed frame without throwing or sending', async () => {
    const { socket, sent } = createTestSocket({ connectionId: 'c1' });
    websocketHandler.open(socket);
    const before = sent.length;
    await websocketHandler.message(socket, '{ not json');
    expect(sent.length).toBe(before);
  });

  it('interrupts subscribed channels including /me channels only when token revocation commits', async () => {
    const { entity: user } = await createUser();
    const { authorization, token } = await createBearerToken(user);
    const inquiry = await createTestInquiry(user.id);
    const inquiryChannel = WS_CHANNELS.inquiryRead.name(inquiry.id);
    const meWireChannel = WS_CHANNELS.meReadManySegmentMemberships.name();

    const { socket, sent } = createTestSocket({
      connectionId: 'c1',
      userId: user.id,
      headers: { authorization },
    });
    websocketHandler.open(socket);
    await websocketHandler.message(
      socket,
      JSON.stringify({ action: 'subscribe', channel: inquiryChannel }),
    );
    await websocketHandler.message(
      socket,
      JSON.stringify({ action: 'subscribe', channel: meWireChannel }),
    );
    sent.length = 0;

    await reauthorizeOpenSubscriptions();
    expect(sentFrames(sent)).toEqual([]);
    expect(connectionIdsByChannel.has(inquiryChannel)).toBe(true);
    expect(connectionIdsByChannel.has(meChannel(meWireChannel, user.id))).toBe(true);

    const revoke = () => db.token.update({ where: { id: token.id }, data: { isActive: false } });
    await expect(
      db.txn(async () => {
        await revoke();
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    await db.token.update({ where: { id: token.id }, data: { lastUsedAt: new Date() } });
    expect(sent).toEqual([]);
    await revoke();
    await waitFor(() => sent.length >= 2);

    expect(connectionIdsByChannel.has(inquiryChannel)).toBe(false);
    expect(connectionIdsByChannel.has(meChannel(meWireChannel, user.id))).toBe(false);
    expect(socket.data.channels.size).toBe(0);
    expect(sentFrames(sent)).toEqual([
      { type: 'subscribeRejected', channel: inquiryChannel },
      { type: 'subscribeRejected', channel: meWireChannel },
    ]);
  });

  it('emits retryable subscribe error when a channel re-probe returns 503', async () => {
    const inquiry = await createTestInquiry();
    const channel = WS_CHANNELS.inquiryRead.name(inquiry.id);
    const authorization = await createAdminBearer();

    const { socket, sent } = createTestSocket({ connectionId: 'c1', headers: { authorization } });
    websocketHandler.open(socket);
    await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));
    sent.length = 0;

    const spy = spyOn(app, 'request').mockImplementationOnce((() =>
      Promise.resolve(new Response('busy', { status: 503 }))) as never);
    try {
      await reauthorizeOpenSubscriptions();
    } finally {
      spy.mockRestore();
    }

    expect(connectionIdsByChannel.has(channel)).toBe(false);
    expect(sentFrames(sent)).toEqual([
      { type: 'error', action: 'subscribe', channel, retryable: true },
    ]);
  });

  it('interrupts an open JWT subscription on rotateUserJwts without waiting for periodic recheck', async () => {
    const { entity: user } = await createUser({ emailVerified: true });
    const { authorization } = await createUserJwt(user);
    const channel = WS_CHANNELS.meReadManySegmentMemberships.name();
    const { socket, sent } = createTestSocket({
      connectionId: 'jwt-rotate',
      userId: user.id,
      headers: { authorization },
    });
    websocketHandler.open(socket);
    await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'subscribed', channel });
    sent.length = 0;

    await rotateUserJwts(user.id);
    await waitFor(() => sent.length > 0);

    expect(socket.data.channels.size).toBe(0);
    expect(sentFrames(sent)).toEqual([{ type: 'subscribeRejected', channel }]);
  });

  it('interrupts an unverified JWT subscription when two-factor authentication is enabled', async () => {
    const { entity: user } = await createUser({ emailVerified: true, twoFactorEnabled: false });
    const { authorization } = await createUserJwt(user);
    const channel = WS_CHANNELS.meReadManySegmentMemberships.name();
    const { socket, sent } = createTestSocket({
      connectionId: 'jwt-2fa',
      userId: user.id,
      headers: { authorization },
    });
    websocketHandler.open(socket);
    await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'subscribed', channel });
    sent.length = 0;

    await db.user.update({ where: { id: user.id }, data: { twoFactorEnabled: true } });
    await waitFor(() => sent.length > 0);

    expect(socket.data.channels.size).toBe(0);
    expect(sentFrames(sent)).toEqual([{ type: 'subscribeRejected', channel }]);
  });

  it('evicts spoofed subscriptions when the spoofed email stops resolving even if the superadmin still has access', async () => {
    const { entity: superadmin } = await createUser({
      platformRole: PlatformRole.superadmin,
      emailVerified: true,
    });
    const { entity: target } = await createUser({ emailVerified: true });
    const { authorization } = await createUserJwt(superadmin);
    const inquiry = await createTestInquiry(target.id);
    const channel = WS_CHANNELS.inquiryRead.name(inquiry.id);

    const { socket, sent } = createTestSocket({ connectionId: 'spoofed' });
    websocketHandler.open(socket);
    await websocketHandler.message(
      socket,
      JSON.stringify({
        action: 'authenticate',
        headers: {
          authorization,
          'x-spoof-user-email': target.email,
        },
      }),
    );
    expect(socket.data.userId).toBe(target.id);
    await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));
    expect(sentFrames(sent).at(-1)).toEqual({ type: 'subscribed', channel });
    sent.length = 0;

    await db.user.update({
      where: { id: target.id },
      data: { email: `renamed-${Bun.randomUUIDv7()}@example.com` },
    });
    await waitFor(() => sent.length > 0);

    expect(socket.data.channels.size).toBe(0);
    expect(socket.data.userId).toBeNull();
    expect(socket.data.headers).toEqual({});
    expect(sentFrames(sent)).toEqual([
      { type: 'subscribeRejected', channel },
      { type: 'spoofRejected' },
    ]);
  });

  it('rejects a subscribe on a spoofed socket whose target email changed while it held no subscriptions', async () => {
    const { entity: superadmin } = await createUser({
      platformRole: PlatformRole.superadmin,
      emailVerified: true,
    });
    const { entity: target } = await createUser({ emailVerified: true });
    const { authorization } = await createUserJwt(superadmin);
    const inquiry = await createTestInquiry(target.id);
    const channel = WS_CHANNELS.inquiryRead.name(inquiry.id);

    const { socket, sent } = createTestSocket({ connectionId: 'spoofed-idle' });
    websocketHandler.open(socket);
    await websocketHandler.message(
      socket,
      JSON.stringify({
        action: 'authenticate',
        headers: {
          authorization,
          'x-spoof-user-email': target.email,
        },
      }),
    );
    expect(socket.data.userId).toBe(target.id);
    sent.length = 0;

    await db.user.update({
      where: { id: target.id },
      data: { email: `renamed-idle-${Bun.randomUUIDv7()}@example.com` },
    });
    await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));

    expect(socket.data.channels.size).toBe(0);
    expect(socket.data.userId).toBeNull();
    expect(socket.data.headers).toEqual({});
    expect(sentFrames(sent)).toEqual([
      { type: 'subscribeRejected', channel },
      { type: 'spoofRejected' },
    ]);
  });

  it('evicts a denied stream during periodic re-authorization before a slower sibling channel probe completes', async () => {
    const { entity: organization } = await createOrganization();
    const inquiry = await createTestInquiry();
    const stream = STREAM_DEFINITIONS.organizationReadManyContacts.name({ id: organization.id });
    const channel = WS_CHANNELS.inquiryRead.name(inquiry.id);
    const authorization = await createAdminBearer();
    const { socket, sent } = createTestSocket({
      connectionId: 'periodic-evict',
      headers: { authorization },
    });
    websocketHandler.open(socket);
    await websocketHandler.message(socket, JSON.stringify({ action: 'open', stream }));
    await websocketHandler.message(socket, JSON.stringify({ action: 'subscribe', channel }));
    sent.length = 0;

    const channelGate = Promise.withResolvers<void>();
    const channelStarted = Promise.withResolvers<void>();
    const realRequest = app.request.bind(app);
    const spy = spyOn(app, 'request').mockImplementation((async (
      input: string,
      init?: RequestInit,
    ) => {
      if (String(input).endsWith('/contacts')) return new Response('forbidden', { status: 403 });
      if (String(input).includes('/inquiry/')) {
        channelStarted.resolve();
        await channelGate.promise;
        return realRequest(input, init);
      }
      return realRequest(input, init);
    }) as never);
    try {
      const pending = reauthorizeOpenSubscriptions();
      await channelStarted.promise;
      sendToStreamLocal(stream, () => 'leaked-after-denial');
      expect(sentFrames(sent)).toEqual([{ type: 'openRejected', stream }]);
      channelGate.resolve();
      await pending;
    } finally {
      channelGate.resolve();
      spy.mockRestore();
    }
  });
});
