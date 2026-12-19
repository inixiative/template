import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { db, redisClient, redisNamespace } from '@template/db';
import type { Contact, Organization, User } from '@template/db/generated/client/client';
import { PlatformRole, TokenOwnerModel } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createContact,
  createOrganizationUser,
  createUser,
} from '@template/db/test';
import { waitFor } from '@template/shared/test/waitFor';
import {
  STREAM_DEFINITIONS,
  streamAppendFrame,
  WS_CHANNELS,
  WS_MAX_PENDING_FRAMES,
  WS_MAX_STREAM_NAME_LENGTH,
} from '@template/shared/ws';
import { app } from '#/app';
import { changeEntitlements } from '#/lib/permissions/changeEntitlements';
import { fetchPermixForUser } from '#/lib/permissions/userPermissions';
import { sendToStreamLocal } from '#/ws/delivery';
import { websocketHandler } from '#/ws/handler';
import { pauseAndReauthorizeSubscriptions } from '#/ws/pauseAndReauthorizeSubscriptions';
import { appendToStream, initWebSocketPubSub } from '#/ws/pubsub';
import { fetchStreamSeq } from '#/ws/queries/fetchStreamSeq';
import { reauthorizeOpenSubscriptions } from '#/ws/reauthorizeOpenSubscriptions';
import { clearRegistry, connectionIdsByStream, connectionsById } from '#/ws/registry';
import { streamSeqKey } from '#/ws/streamSeq';
import { createTestSocket, type SentFrame, sentFrames } from '#tests/createTestSocket';
import { createBearerToken } from '#tests/utils/createBearerToken';
import { createKeyedToken } from '#tests/utils/createKeyedToken';

const waitWithinMicrotasks = async (predicate: () => boolean, attempts = 10_000): Promise<void> => {
  for (let i = 0; !predicate(); i++) {
    if (i >= attempts) throw new Error('waitWithinMicrotasks: predicate never held');
    await Promise.resolve();
  }
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

const withStreamRouteStatus = async (
  status: number,
  run: () => Promise<unknown> | undefined,
): Promise<void> => {
  const realRequest = app.request.bind(app);
  const spy = spyOn(app, 'request').mockImplementation(((
    input: string,
    init?: RequestInit,
    bindings?: Parameters<typeof app.request>[2],
  ) =>
    String(input).endsWith('/contacts')
      ? Promise.resolve(new Response('unavailable', { status }))
      : realRequest(input, init, bindings)) as never);
  try {
    await run();
  } finally {
    spy.mockRestore();
  }
};

type SnapshotFrame = SentFrame & {
  seq: number;
  payload: { data: Array<{ id: string; label?: string | null }>; pagination: { total: number } };
};

describe('data streams (real app)', () => {
  let member: User;
  let organization: Organization;
  let contact: Contact;
  let memberBearer: string;
  let stream: string;

  beforeEach(async () => {
    const { context } = await createOrganizationUser({ role: 'member' });
    member = context.user;
    organization = context.organization;
    ({ entity: contact } = await createContact(
      { ownerModel: 'Organization', organizationId: organization.id },
      { organization },
    ));
    memberBearer = (await createBearerToken(member)).authorization;
    stream = STREAM_DEFINITIONS.organizationReadManyContacts.name({ id: organization.id });
  });

  afterEach(() => clearRegistry());

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  const connect = (authorization?: string) => {
    const handle = createTestSocket({ headers: authorization ? { authorization } : {} });
    websocketHandler.open(handle.socket);
    handle.sent.length = 0;
    return handle;
  };

  const openFrame = (name: string) => JSON.stringify({ action: 'open', stream: name });

  it('acknowledges an authorized open, then sends the route response as the snapshot', async () => {
    const { socket, sent } = connect(memberBearer);
    await websocketHandler.message(socket, openFrame(stream));

    const [opened] = sentFrames(sent);
    const snapshot = sentFrames<SnapshotFrame>(sent)[1];
    expect(opened).toEqual({ type: 'opened', stream });
    expect(snapshot).toMatchObject({ category: 'data', action: 'snapshot', stream });
    expect(snapshot.seq).toBeNumber();
    expect(snapshot.payload.data.map((row: { id: string }) => row.id)).toEqual([contact.id]);
    expect(snapshot.payload.pagination.total).toBe(1);
    expect([...(connectionIdsByStream.get(stream) ?? [])]).toEqual([socket.data.connectionId]);
  });

  it('rejects an open from a connection without a credential', async () => {
    const { socket, sent } = connect();
    await websocketHandler.message(socket, openFrame(stream));

    expect(sentFrames(sent)).toEqual([{ type: 'openRejected', stream }]);
    expect(connectionIdsByStream.has(stream)).toBe(false);
    expect(socket.data.streams.size).toBe(0);
  });

  it('rejects an open by a user the route forbids', async () => {
    const { entity: outsider } = await createUser();
    const { socket, sent } = connect((await createBearerToken(outsider)).authorization);
    await websocketHandler.message(socket, openFrame(stream));

    expect(sentFrames(sent)).toEqual([{ type: 'openRejected', stream }]);
    expect(connectionIdsByStream.has(stream)).toBe(false);
  });

  it('answers a 5xx or 429 snapshot with a retryable error, not a rejection', async () => {
    for (const status of [500, 503, 429]) {
      const { socket, sent } = connect(memberBearer);
      await withStreamRouteStatus(status, () =>
        websocketHandler.message(socket, openFrame(stream)),
      );

      expect(sentFrames(sent)).toEqual([
        { type: 'error', action: 'open', stream, retryable: true },
      ]);
      expect(connectionIdsByStream.has(stream)).toBe(false);
      clearRegistry();
    }
  });

  it('rejects non-canonical names: trailing segments, duplicate keys', async () => {
    const { socket, sent } = connect(memberBearer);
    const junk = [`${stream}:junk`, `organizationReadManyContacts:id:nope:id:${organization.id}`];
    for (const name of junk) await websocketHandler.message(socket, openFrame(name));

    expect(sentFrames(sent)).toEqual(junk.map((name) => ({ type: 'openRejected', stream: name })));
    expect(connectionIdsByStream.size).toBe(0);
  });

  it('rejects dot-segment params that would resolve to a different route', async () => {
    const { socket, sent } = connect(memberBearer);
    const dotted = ['organizationReadManyContacts:id:..', 'organizationReadManyContacts:id:.'];
    for (const name of dotted) await websocketHandler.message(socket, openFrame(name));

    expect(sentFrames(sent)).toEqual(
      dotted.map((name) => ({ type: 'openRejected', stream: name })),
    );
    expect(connectionIdsByStream.size).toBe(0);
  });

  it('answers every open past the pending-frame cap with a retryable error', async () => {
    const { entity: flooder } = await createUser();
    const { socket, sent } = connect((await createBearerToken(flooder)).authorization);
    const names = Array.from({ length: WS_MAX_PENDING_FRAMES + 8 }, () =>
      STREAM_DEFINITIONS.organizationReadManyContacts.name({ id: Bun.randomUUIDv7() }),
    );
    await Promise.all(names.map((name) => websocketHandler.message(socket, openFrame(name))));

    const answered = sentFrames(sent);
    expect(answered).toHaveLength(names.length);
    expect(new Set(answered.map((frame) => frame.stream))).toEqual(new Set(names));
    for (const name of names.slice(WS_MAX_PENDING_FRAMES)) {
      expect(answered).toContainEqual({
        type: 'error',
        action: 'open',
        stream: name,
        retryable: true,
      });
    }
  });

  it('opens of one stream queued behind each other read one snapshot, and every open is answered', async () => {
    const { socket, sent } = connect(memberBearer);
    const probe = spyOn(app, 'request');
    try {
      await Promise.all(
        Array.from({ length: 6 }, () => websocketHandler.message(socket, openFrame(stream))),
      );
      expect(
        probe.mock.calls.filter(([input]) => String(input).endsWith('/contacts')),
      ).toHaveLength(1);
    } finally {
      probe.mockRestore();
    }

    const answered = sentFrames(sent);
    expect(answered.filter((frame) => frame.type === 'opened')).toHaveLength(6);
    expect(answered.filter((frame) => frame.action === 'snapshot')).toHaveLength(1);
    expect(answered.at(-1)).toMatchObject({ action: 'snapshot', stream });
    expect(socket.data.latestStreamFrames.size).toBe(0);
  });

  it('an open superseded by a queued close reads nothing and leaves the stream closed', async () => {
    const { socket, sent } = connect(memberBearer);
    const probe = spyOn(app, 'request');
    try {
      await Promise.all([
        websocketHandler.message(socket, openFrame(stream)),
        websocketHandler.message(socket, JSON.stringify({ action: 'close', stream })),
      ]);
      expect(probe).not.toHaveBeenCalled();
    } finally {
      probe.mockRestore();
    }

    expect(sentFrames(sent)).toEqual([
      { type: 'opened', stream },
      { type: 'closed', stream },
    ]);
    expect(connectionIdsByStream.has(stream)).toBe(false);
  });

  it('an open dequeued after the socket closed leaves nothing indexed', async () => {
    const { socket } = connect(memberBearer);
    const first = websocketHandler.message(socket, openFrame(stream));
    const second = websocketHandler.message(socket, openFrame('organizationReadManyContacts:id:x'));
    websocketHandler.close(socket);
    await Promise.all([first, second]);

    expect(connectionIdsByStream.size).toBe(0);
    expect(socket.data.streams.size).toBe(0);
  });

  it('rejects names outside the stream registry, including query channels', async () => {
    const { socket, sent } = connect(memberBearer);
    const queryChannel = WS_CHANNELS.inquiryRead.name(contact.id);
    await websocketHandler.message(socket, openFrame('nope:id:x'));
    await websocketHandler.message(socket, openFrame(queryChannel));
    await websocketHandler.message(socket, openFrame('organizationReadManyContacts'));

    expect(sentFrames(sent)).toEqual([
      { type: 'openRejected', stream: 'nope:id:x' },
      { type: 'openRejected', stream: queryChannel },
      { type: 'openRejected', stream: 'organizationReadManyContacts' },
    ]);
    expect(connectionIdsByStream.size).toBe(0);
  });

  it('holds appends published while the snapshot is in flight and sends them after it', async () => {
    const { socket, sent } = connect(memberBearer);
    const pending = websocketHandler.message(socket, openFrame(stream));
    await waitWithinMicrotasks(() => connectionIdsByStream.has(stream));

    const append = streamAppendFrame(stream, 1, { type: 'remove', payload: { id: 'in-flight' } });
    sendToStreamLocal(stream, () => JSON.stringify(append));
    expect(sent).toEqual([]);
    await pending;

    expect(
      sentFrames(sent).map((frame) => (frame.type === 'opened' ? 'opened' : frame.action)),
    ).toEqual(['opened', 'snapshot', 'append']);
    expect(sentFrames(sent)[2]).toEqual(append);
  });

  it('delivers appends directly once the stream is open', async () => {
    const { socket, sent } = connect(memberBearer);
    await websocketHandler.message(socket, openFrame(stream));
    sent.length = 0;

    const append = streamAppendFrame(stream, 1, { type: 'remove', payload: { id: 'x' } });
    sendToStreamLocal(stream, () => JSON.stringify(append));

    expect(sentFrames(sent)).toEqual([append]);
  });

  it('close stops delivery and confirms', async () => {
    const { socket, sent } = connect(memberBearer);
    await websocketHandler.message(socket, openFrame(stream));
    await websocketHandler.message(socket, JSON.stringify({ action: 'close', stream }));

    expect(sentFrames(sent).at(-1)).toEqual({ type: 'closed', stream });
    expect(connectionIdsByStream.has(stream)).toBe(false);
    expect(socket.data.streams.has(stream)).toBe(false);
  });

  it('closing the socket closes every stream on it', async () => {
    const { socket } = connect(memberBearer);
    await websocketHandler.message(socket, openFrame(stream));
    websocketHandler.close(socket);

    expect(connectionIdsByStream.has(stream)).toBe(false);
  });

  it('an identity change closes open streams so they must be re-authorized', async () => {
    const { socket } = connect(memberBearer);
    socket.data.userId = member.id;
    await websocketHandler.message(socket, openFrame(stream));
    await websocketHandler.message(socket, JSON.stringify({ action: 'logout' }));

    expect(connectionIdsByStream.has(stream)).toBe(false);
    expect(socket.data.streams.size).toBe(0);
  });

  it('switching the same user to a narrower credential closes streams it cannot read', async () => {
    const { context: other } = await createOrganizationUser({ role: 'member' }, { user: member });
    const { rawKey } = await createKeyedToken(
      { ownerModel: TokenOwnerModel.OrganizationUser },
      { organizationUser: other.organizationUser },
    );
    const { socket, sent } = connect();
    const authenticate = (authorization: string) =>
      websocketHandler.message(
        socket,
        JSON.stringify({ action: 'authenticate', headers: { authorization } }),
      );

    await authenticate(memberBearer);
    await websocketHandler.message(socket, openFrame(stream));
    expect(connectionIdsByStream.has(stream)).toBe(true);

    await authenticate(`Bearer ${rawKey}`);
    expect(socket.data.userId).toBeNull();
    expect(connectionIdsByStream.has(stream)).toBe(false);

    sent.length = 0;
    await websocketHandler.message(socket, openFrame(stream));
    expect(sentFrames(sent)).toEqual([{ type: 'openRejected', stream }]);
  });

  it('re-sending the same credential keeps open streams', async () => {
    const { socket } = connect();
    const authenticate = () =>
      websocketHandler.message(
        socket,
        JSON.stringify({ action: 'authenticate', headers: { authorization: memberBearer } }),
      );
    await authenticate();
    await websocketHandler.message(socket, openFrame(stream));
    await authenticate();

    expect(connectionIdsByStream.has(stream)).toBe(true);
  });

  it('an open resolving after the socket closed neither indexes nor sends', async () => {
    const { socket, sent } = connect(memberBearer);
    const pending = websocketHandler.message(socket, openFrame(stream));
    await waitWithinMicrotasks(() => connectionIdsByStream.has(stream));
    websocketHandler.close(socket);
    await pending;

    expect(connectionIdsByStream.has(stream)).toBe(false);
    expect(sent).toEqual([]);
  });

  describe('sequence numbers', () => {
    // Its own member, so these reads do not spend the shared member's HTTP rate-limit budget.
    let bearer: string;
    beforeEach(async () => {
      await initWebSocketPubSub();
      const { context } = await createOrganizationUser({ role: 'member' }, { organization });
      bearer = (await createBearerToken(context.user)).authorization;
    });

    const appendsOf = (sent: string[]) =>
      sentFrames<SnapshotFrame>(sent).filter((frame) => frame.action === 'append');

    it('stamps the snapshot with the seq of the last append before its read', async () => {
      await appendToStream(stream, { type: 'remove', payload: { id: 'before' } });
      const { seq: counter } = await fetchStreamSeq(redisClient(), streamSeqKey(stream));
      const { socket, sent } = connect(bearer);
      await websocketHandler.message(socket, openFrame(stream));

      expect(sentFrames(sent)[1]).toMatchObject({ action: 'snapshot', seq: counter });
    });

    it('an append landing during the snapshot read is delivered once, after the snapshot, one seq past it', async () => {
      await appendToStream(stream, { type: 'remove', payload: { id: 'before' } });
      await settle();
      const { socket, sent } = connect(bearer);
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let reading = false;
      const realRequest = app.request.bind(app);
      const spy = spyOn(app, 'request').mockImplementation((async (
        input: string,
        init?: RequestInit,
        bindings?: Parameters<typeof app.request>[2],
      ) => {
        if (!String(input).endsWith('/contacts')) return realRequest(input, init, bindings);
        reading = true;
        await gate;
        return realRequest(input, init, bindings);
      }) as never);
      try {
        const pending = websocketHandler.message(socket, openFrame(stream));
        await waitFor(() => reading);
        await appendToStream(stream, { type: 'remove', payload: { id: 'during' } });
        await waitFor(() => socket.data.heldAppends.get(stream)?.length === 1);
        release();
        await pending;
      } finally {
        spy.mockRestore();
      }

      const [opened, , ...rest] = sentFrames(sent);
      const snapshot = sentFrames<SnapshotFrame>(sent)[1];
      expect(opened).toEqual({ type: 'opened', stream });
      expect(rest).toEqual([
        streamAppendFrame(stream, snapshot.seq + 1, { type: 'remove', payload: { id: 'during' } }),
      ]);
    });

    it('a dropped frame closes the socket; a reconnect snapshots the current state at the current seq', async () => {
      const dropped = connect(bearer);
      await websocketHandler.message(dropped.socket, openFrame(stream));
      dropped.dropSends();

      const { entity: created } = await createContact(
        { ownerModel: 'Organization', organizationId: organization.id },
        { organization },
      );
      await appendToStream(stream, { type: 'upsert', payload: { id: created.id } });
      await waitFor(() => dropped.closeInfo() !== null);

      expect(dropped.closeInfo()).toEqual({ code: 1013, reason: 'frame dropped' });
      expect(connectionsById.has(dropped.socket.data.connectionId)).toBe(false);
      expect(
        connectionIdsByStream.get(stream)?.has(dropped.socket.data.connectionId) ?? false,
      ).toBe(false);

      const reconnected = connect(bearer);
      await websocketHandler.message(reconnected.socket, openFrame(stream));
      const snapshot = sentFrames<SnapshotFrame>(reconnected.sent)[1];
      expect(snapshot.seq).toBe((await fetchStreamSeq(redisClient(), streamSeqKey(stream))).seq);
      expect(snapshot.payload.data.map((row: { id: string }) => row.id)).toContain(created.id);

      await appendToStream(stream, { type: 'remove', payload: { id: created.id } });
      await waitFor(() => appendsOf(reconnected.sent).length === 1);
      expect(appendsOf(reconnected.sent)[0].seq).toBe(snapshot.seq + 1);
    });

    const freshStream = async () => {
      const { context } = await createOrganizationUser({ role: 'member' });
      return {
        name: STREAM_DEFINITIONS.organizationReadManyContacts.name({ id: context.organization.id }),
        authorization: (await createBearerToken(context.user)).authorization,
      };
    };

    it('an unauthorized open creates no Redis key, and junk names never reach Redis', async () => {
      const redis = redisClient();
      const { socket, sent } = connect();
      const knownFamily = STREAM_DEFINITIONS.organizationReadManyContacts.name({
        id: Bun.randomUUIDv7(),
      });
      const overLong = STREAM_DEFINITIONS.organizationReadManyContacts.name({
        id: 'x'.repeat(WS_MAX_STREAM_NAME_LENGTH),
      });
      const unknownFamily = `junk-i-${'x'.repeat(100_000)}`;
      const wsKeys = async () => (await redis.keys(`${redisNamespace.ws}:*`)).sort();
      const wsKeysBefore = await wsKeys();
      const evals = spyOn(redis, 'eval');
      try {
        for (const name of [overLong, unknownFamily])
          await websocketHandler.message(socket, openFrame(name));
        expect(evals).not.toHaveBeenCalled();
        for (let i = 0; i < 5; i++) await websocketHandler.message(socket, openFrame(knownFamily));
      } finally {
        evals.mockRestore();
      }

      const answers = sentFrames(sent).map((frame) => frame.type);
      expect(answers.slice(0, 2)).toEqual(['openRejected', 'openRejected']);
      expect(answers).toHaveLength(7);
      expect(await redis.exists(streamSeqKey(knownFamily))).toBe(0);
      expect(await wsKeys()).toEqual(wsKeysBefore);
      expect(connectionIdsByStream.size).toBe(0);
    });

    it('an authorized open seeds an absent counter with its stamp, so the next append is one past it', async () => {
      const fresh = await freshStream();
      expect(await redisClient().exists(streamSeqKey(fresh.name))).toBe(0);
      const { socket, sent } = connect(fresh.authorization);
      await websocketHandler.message(socket, openFrame(fresh.name));

      const snapshot = sentFrames<SnapshotFrame>(sent)[1];
      expect(await redisClient().get(streamSeqKey(fresh.name))).toBe(String(snapshot.seq));
      await appendToStream(fresh.name, { type: 'remove', payload: { id: 'next' } });
      await waitFor(() => appendsOf(sent).length === 1);
      expect(appendsOf(sent)[0].seq).toBe(snapshot.seq + 1);
    });

    it('a counter created between the seq read and the claim re-reads the snapshot under the new counter', async () => {
      const fresh = await freshStream();
      const { socket, sent } = connect(fresh.authorization);
      const realRequest = app.request.bind(app);
      let reads = 0;
      const spy = spyOn(app, 'request').mockImplementation((async (
        input: string,
        init?: RequestInit,
        bindings?: Parameters<typeof app.request>[2],
      ) => {
        if (!String(input).endsWith('/contacts')) return realRequest(input, init, bindings);
        if (++reads === 1)
          await appendToStream(fresh.name, { type: 'remove', payload: { id: 'racing' } });
        return realRequest(input, init, bindings);
      }) as never);
      try {
        await websocketHandler.message(socket, openFrame(fresh.name));
      } finally {
        spy.mockRestore();
      }

      const [opened, , ...rest] = sentFrames(sent);
      const snapshot = sentFrames<SnapshotFrame>(sent)[1];
      expect(reads).toBe(2);
      expect(opened).toEqual({ type: 'opened', stream: fresh.name });
      expect(snapshot.seq).toBe(Number(await redisClient().get(streamSeqKey(fresh.name))));
      expect(rest.map((frame) => frame.seq)).toEqual([snapshot.seq]);
    });

    it('a dropped snapshot closes the socket instead of leaving the stream open without one', async () => {
      const { socket, dropSends, closeInfo } = connect(bearer);
      dropSends();
      await websocketHandler.message(socket, openFrame(stream));

      expect(closeInfo()?.code).toBe(1013);
      expect(connectionIdsByStream.has(stream)).toBe(false);
    });
  });

  describe('re-authorization of open subscriptions', () => {
    it('shares checks across tabs with identical credentials and keeps authorized streams live', async () => {
      const second = (await createBearerToken(member)).authorization;
      const tabs = Array.from({ length: 8 }, (_, i) => connect(i < 6 ? memberBearer : second));
      await Promise.all(
        tabs.map(({ socket }) => websocketHandler.message(socket, openFrame(stream))),
      );
      for (const { socket, sent } of tabs) {
        expect(socket.data.streams.has(stream)).toBe(true);
        sent.length = 0;
      }
      const probe = spyOn(app, 'request');
      try {
        pauseAndReauthorizeSubscriptions([member.id]);
        pauseAndReauthorizeSubscriptions([member.id]);
        await reauthorizeOpenSubscriptions();
        expect(
          probe.mock.calls.filter(([input]) => String(input).endsWith('/contacts')),
        ).toHaveLength(2);
        sendToStreamLocal(stream, () => 'live');
        for (const { sent } of tabs) expect(sent).toEqual(['live']);
      } finally {
        probe.mockRestore();
      }
    });

    it('does not release a missed append or resume on a stale probe when access changes again', async () => {
      const { socket, sent } = connect(memberBearer);
      await websocketHandler.message(socket, openFrame(stream));
      sent.length = 0;
      const gate = Promise.withResolvers<void>();
      const started = Promise.withResolvers<void>();
      const real = app.request.bind(app);
      const spy = spyOn(app, 'request').mockImplementationOnce(async (input, init, env) => {
        const response = await real(input, init, env);
        started.resolve();
        await gate.promise;
        return response;
      });
      try {
        pauseAndReauthorizeSubscriptions(null);
        await started.promise;
        sendToStreamLocal(stream, () => 'missed');
        expect(sent).toEqual([]);
        await db.organizationUser.update({
          where: { organizationId_userId: { organizationId: organization.id, userId: member.id } },
          data: { deletedAt: new Date() },
        });
        gate.resolve();
        await reauthorizeOpenSubscriptions();
        expect(sentFrames(sent)).toEqual([{ type: 'openRejected', stream }]);
      } finally {
        gate.resolve();
        spy.mockRestore();
      }
    });

    it('projects the actual contact page per token and never forwards a raw append to a limited reader', async () => {
      const {
        context: { user: owner },
      } = await createOrganizationUser({ role: 'owner' }, { organization });
      const entitlement = {
        sourceModel: 'Organization' as const,
        sourceId: organization.id,
        resource: 'Contact' as const,
        sourcePath: 'organization',
        actions: ['read'],
      };
      const { entity: token, rawKey } = await createKeyedToken(
        {
          ownerModel: 'Organization',
          organizationId: organization.id,
          role: null,
          full: false,
          entitlements: [{ ...entitlement, lens: { root: { picks: ['id', 'label'] } } }],
        },
        { organization },
      );
      const { socket, sent } = connect(`Bearer ${rawKey}`);
      await websocketHandler.message(socket, openFrame(stream));
      expect(sentFrames(sent)).toMatchObject([
        { type: 'opened', stream },
        { action: 'snapshot', payload: { data: [{ id: contact.id, label: contact.label }] } },
      ]);
      expect(sentFrames<SnapshotFrame>(sent)[1].payload.data).toEqual([
        { id: contact.id, label: contact.label },
      ]);
      sent.length = 0;
      const response = await app.request(`/api/v1/organization/${organization.id}/contacts`, {
        headers: socket.data.headers,
      });
      expect(((await response.json()) as { data: unknown }).data).toEqual([
        { id: contact.id, label: contact.label },
      ]);
      const detail = await app.request(`/api/v1/contact/${contact.id}`, {
        headers: socket.data.headers,
      });
      expect(await detail.json()).toEqual({ data: { id: contact.id, label: contact.label } });
      const update = streamAppendFrame(stream, 123, {
        type: 'upsert',
        payload: { ...contact, label: 'changed' },
      });
      sendToStreamLocal(stream, () => JSON.stringify(update));
      await waitFor(() => sent.length > 0);
      expect(sentFrames(sent)).toEqual([
        { ...update, payload: { id: contact.id, label: 'changed' } },
      ]);
      sent.length = 0;
      const writer = await fetchPermixForUser(owner.id);
      if (!writer) throw new Error('Missing organization owner');
      await changeEntitlements(
        writer,
        { model: 'Token', id: token.id },
        { add: [{ ...entitlement, lens: { root: { picks: ['id'] } } }] },
      );
      sendToStreamLocal(stream, () => JSON.stringify(update));
      await reauthorizeOpenSubscriptions();
      expect(sentFrames(sent)).toEqual([{ type: 'resync', stream }]);
      await websocketHandler.message(socket, openFrame(stream));
      expect(sentFrames<SnapshotFrame>(sent).at(-1)?.payload.data).toEqual([{ id: contact.id }]);
      sent.length = 0;
      sendToStreamLocal(stream, () =>
        JSON.stringify(
          streamAppendFrame(stream, 124, { type: 'remove', payload: { id: contact.id } }),
        ),
      );
      await waitFor(() => sent.length > 0);
      expect(sentFrames(sent)).toEqual([{ type: 'resync', stream }]);
    });

    it('filters rows before counting or paging and hides ids on a newly excluded update', async () => {
      const { entity: shown } = await createContact(
        { ownerModel: 'Organization', organizationId: organization.id, label: 'visible' },
        { organization },
      );
      await db.contact.createManyAndReturn({
        data: Array.from({ length: 101 }, (_, index) => ({
          ownerModel: 'Organization' as const,
          organizationId: organization.id,
          type: 'email' as const,
          value: { address: `hidden${index}@example.com` },
          label: 'hidden',
        })),
      });
      const { rawKey } = await createKeyedToken(
        {
          ownerModel: 'Organization',
          organizationId: organization.id,
          role: null,
          full: false,
          entitlements: [
            {
              sourceModel: 'Organization',
              sourceId: organization.id,
              sourcePath: 'organization',
              resource: 'Contact',
              actions: ['read'],
              lens: {
                root: {
                  picks: ['id'],
                  where: { field: 'label', operator: 'equals', value: 'visible' },
                },
              },
            },
          ],
        },
        { organization },
      );
      const { socket, sent } = connect(`Bearer ${rawKey}`);
      const delegate = db.entitlement;
      const findMany = delegate.findMany;
      let lensReads = 0;
      delegate.findMany = ((args) => {
        if (args?.select?.lens) lensReads++;
        return findMany(args);
      }) as typeof findMany;
      try {
        const response = await app.request(
          `/api/v1/organization/${organization.id}/contacts?pageSize=1`,
          { headers: socket.data.headers },
        );
        expect(await response.json()).toMatchObject({
          data: [{ id: shown.id }],
          pagination: { total: 1, totalPages: 1 },
        });
        expect(lensReads).toBe(1);
      } finally {
        delegate.findMany = findMany;
      }
      await websocketHandler.message(socket, openFrame(stream));
      expect(sentFrames<SnapshotFrame>(sent)[1].payload.data).toEqual([{ id: shown.id }]);
      sent.length = 0;
      sendToStreamLocal(stream, () =>
        JSON.stringify(
          streamAppendFrame(stream, 2, { type: 'upsert', payload: { ...shown, label: 'hidden' } }),
        ),
      );
      await waitFor(() => sent.length > 0);
      expect(sentFrames(sent)).toEqual([{ type: 'resync', stream }]);
    });

    it('requests just one new snapshot when an authorized stream missed multiple updates', async () => {
      const { socket, sent } = connect(memberBearer);
      await websocketHandler.message(socket, openFrame(stream));
      sent.length = 0;
      pauseAndReauthorizeSubscriptions(null);
      sendToStreamLocal(stream, () => 'first');
      sendToStreamLocal(stream, () => 'second');
      expect(sent).toEqual([]);
      await reauthorizeOpenSubscriptions();
      expect(sentFrames(sent)).toEqual([{ type: 'resync', stream }]);
    });

    it('keeps a stream the credential can still read', async () => {
      const { socket, sent } = connect(memberBearer);
      await websocketHandler.message(socket, openFrame(stream));
      sent.length = 0;

      await reauthorizeOpenSubscriptions();

      expect(sent).toEqual([]);
      expect(connectionIdsByStream.has(stream)).toBe(true);
    });

    it('discards an already authorized snapshot and held appends when access changes during open', async () => {
      const { socket, sent } = connect(memberBearer);
      const gate = Promise.withResolvers<void>();
      const ready = Promise.withResolvers<void>();
      const realRequest = app.request.bind(app);
      const spy = spyOn(app, 'request').mockImplementation((async (
        input: string,
        init?: RequestInit,
        bindings?: Parameters<typeof app.request>[2],
      ) => {
        const response = await realRequest(input, init, bindings);
        if (String(input).endsWith('/contacts')) {
          ready.resolve();
          await gate.promise;
        }
        return response;
      }) as never);
      try {
        const pending = websocketHandler.message(socket, openFrame(stream));
        await ready.promise;
        sendToStreamLocal(stream, () => 'held');
        expect(socket.data.heldAppends.get(stream)).toEqual(['held']);
        await db.organizationUser.update({
          where: { organizationId_userId: { organizationId: organization.id, userId: member.id } },
          data: { deletedAt: new Date() },
        });
        gate.resolve();
        await pending;
        expect(socket.data.heldAppends.size).toBe(0);
        expect(sentFrames(sent)).toEqual([
          { type: 'error', action: 'open', stream, retryable: true },
        ]);
      } finally {
        gate.resolve();
        spy.mockRestore();
      }
    });

    it('stops delivery at commit and rejects a removed member without waiting for a periodic check', async () => {
      const { entity: membership, context } = await createOrganizationUser(
        { role: 'member' },
        { organization },
      );
      const revocable = connect((await createBearerToken(context.user)).authorization);
      const staying = connect(memberBearer);
      revocable.socket.data.userId = context.user.id;
      staying.socket.data.userId = member.id;
      await websocketHandler.message(revocable.socket, openFrame(stream));
      await websocketHandler.message(staying.socket, openFrame(stream));
      revocable.sent.length = 0;
      staying.sent.length = 0;

      await db.txn(() =>
        db.organizationUser.update({
          where: { id: membership.id },
          data: { deletedAt: new Date() },
        }),
      );

      const append = streamAppendFrame(stream, 1, { type: 'remove', payload: { id: 'x' } });
      sendToStreamLocal(stream, () => JSON.stringify(append));

      await waitFor(() => revocable.sent.length > 0);
      expect(sentFrames(revocable.sent)).toEqual([{ type: 'openRejected', stream }]);
      expect(revocable.socket.data.streams.has(stream)).toBe(false);
      expect(sentFrames(staying.sent).map((frame) => frame.action)).toEqual(['append']);
    });

    it('closes a stream with a retryable error when the recheck hits a 5xx', async () => {
      const { socket, sent } = connect(memberBearer);
      await websocketHandler.message(socket, openFrame(stream));
      sent.length = 0;

      await withStreamRouteStatus(503, () => reauthorizeOpenSubscriptions());

      expect(sentFrames(sent)).toEqual([
        { type: 'error', action: 'open', stream, retryable: true },
      ]);
      expect(connectionIdsByStream.has(stream)).toBe(false);
    });

    it('a targeted recheck does not swallow a pending full sweep', async () => {
      const first = connect(memberBearer);
      const second = connect((await createBearerToken(member)).authorization);
      for (const { socket } of [first, second])
        await websocketHandler.message(socket, openFrame(stream));
      const probe = spyOn(app, 'request');
      try {
        await Promise.all([
          reauthorizeOpenSubscriptions([first.socket]),
          reauthorizeOpenSubscriptions(),
        ]);
        expect(
          probe.mock.calls.filter(([input]) => String(input).endsWith('/contacts')),
        ).toHaveLength(2);
      } finally {
        probe.mockRestore();
      }
    });

    it('does not pile up a second recheck while one is still queued', async () => {
      const { socket } = connect(memberBearer);
      await websocketHandler.message(socket, openFrame(stream));
      const probe = spyOn(app, 'request');
      try {
        await Promise.all([reauthorizeOpenSubscriptions(), reauthorizeOpenSubscriptions()]);
        expect(
          probe.mock.calls.filter(([input]) => String(input).endsWith('/contacts')),
        ).toHaveLength(1);
      } finally {
        probe.mockRestore();
      }
    });

    it('evicts the connection when the recheck itself throws', async () => {
      const { socket, closeInfo } = connect(memberBearer);
      await websocketHandler.message(socket, openFrame(stream));
      const run = spyOn(socket.data.queue, 'run').mockRejectedValue(new Error('recheck broke'));
      try {
        await reauthorizeOpenSubscriptions();
      } finally {
        run.mockRestore();
      }

      expect(closeInfo()?.code).toBe(1011);
      expect(connectionsById.has(socket.data.connectionId)).toBe(false);
      expect(connectionIdsByStream.has(stream)).toBe(false);
    });
  });
  describe('adversarial review', () => {
    const withIdentifyStatus = async (
      status: number,
      run: () => Promise<unknown> | undefined,
    ): Promise<void> => {
      const realRequest = app.request.bind(app);
      const spy = spyOn(app, 'request').mockImplementation(((
        input: string,
        init?: RequestInit,
        bindings?: Parameters<typeof app.request>[2],
      ) =>
        String(input).endsWith('/api/v1/identify')
          ? Promise.resolve(new Response('busy', { status }))
          : realRequest(input, init, bindings)) as never);
      try {
        await run();
      } finally {
        spy.mockRestore();
      }
    };

    it('a transient /identify failure keeps the identity and its streams and answers a retryable error', async () => {
      const { entity: user } = await createUser();
      await createOrganizationUser({ role: 'member' }, { organization, user });
      const { authorization } = await createBearerToken(user);
      const { socket, sent } = connect();
      const authenticate = () =>
        websocketHandler.message(
          socket,
          JSON.stringify({ action: 'authenticate', headers: { authorization } }),
        );
      await authenticate();
      await websocketHandler.message(socket, openFrame(stream));
      sent.length = 0;

      await withIdentifyStatus(429, authenticate);

      expect(sentFrames(sent)).toEqual([
        { type: 'error', action: 'authenticate', retryable: true },
      ]);
      expect(socket.data.headers.authorization).toBe(authorization);
      expect(connectionIdsByStream.has(stream)).toBe(true);
    });

    it('a transient /identify failure during a spoof is not a spoof rejection', async () => {
      const { entity: admin } = await createUser({ platformRole: PlatformRole.superadmin });
      const { authorization } = await createBearerToken(admin);
      const { socket, sent } = connect();
      await withIdentifyStatus(503, () =>
        websocketHandler.message(
          socket,
          JSON.stringify({
            action: 'authenticate',
            headers: { authorization, 'x-spoof-user-email': member.email },
          }),
        ),
      );
      expect(sentFrames(sent)).toEqual([
        { type: 'error', action: 'authenticate', retryable: true },
      ]);
    });

    it('a probe that throws closes that stream as retryable and still rechecks the rest', async () => {
      const { entity: user } = await createUser();
      const { context: other } = await createOrganizationUser({ role: 'member' }, { user });
      await createOrganizationUser({ role: 'member' }, { organization, user });
      const otherStream = STREAM_DEFINITIONS.organizationReadManyContacts.name({
        id: other.organization.id,
      });
      const { socket, sent } = connect((await createBearerToken(user)).authorization);
      await websocketHandler.message(socket, openFrame(otherStream));
      await websocketHandler.message(socket, openFrame(stream));
      sent.length = 0;

      const spy = spyOn(app, 'request').mockImplementation(((input: string) =>
        String(input).includes(other.organization.id)
          ? Promise.reject(new Error('boom'))
          : Promise.resolve(new Response(null, { status: 403 }))) as never);
      try {
        await reauthorizeOpenSubscriptions();
      } finally {
        spy.mockRestore();
      }

      expect(sentFrames(sent)).toEqual([
        { type: 'error', action: 'open', stream: otherStream, retryable: true },
        { type: 'openRejected', stream },
      ]);
    });
  });
});
