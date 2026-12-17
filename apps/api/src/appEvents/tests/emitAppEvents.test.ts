import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { db } from '@template/db';
import { cleanupTouchedTables } from '@template/db/test';
import { emitAppEvents } from '#/appEvents/emitAppEvents';
import { type AppEventEmission, AppEventName, appEventHandlers } from '#/appEvents/handlers';
import type { AppEventPayload } from '#/appEvents/types';
import { observeRegistry } from '#/lib/observe';

const userCreated = (userId: string): AppEventEmission => ({
  name: 'user.created',
  data: { userId, isGuest: false },
});

const segmentMembersAdded = (segmentId: string): AppEventEmission => ({
  name: 'segment.membersAdded',
  data: { segmentId, ownerModel: 'Space', ownerId: 'space-1', customerRelationshipIds: ['cr-1'] },
});

describe('emitAppEvents', () => {
  const originalHandlers = { ...appEventHandlers };
  const recordedGroups: AppEventPayload[][] = [];
  const userCreatedHandler = mock(async (_event: AppEventPayload) => {});
  const segmentMembersAddedHandler = mock(async (_event: AppEventPayload) => {});

  beforeEach(() => {
    appEventHandlers[AppEventName.userCreated] = userCreatedHandler;
    appEventHandlers[AppEventName.segmentMembersAdded] = segmentMembersAddedHandler;
    observeRegistry.register('test-recorder', {
      record: async (events) => {
        recordedGroups.push(events);
      },
    });
  });

  afterEach(async () => {
    observeRegistry.unregister('test-recorder');
    for (const [name, handler] of Object.entries(originalHandlers)) {
      appEventHandlers[name as keyof typeof appEventHandlers] = handler;
    }
    recordedGroups.length = 0;
    userCreatedHandler.mockReset();
    segmentMembersAddedHandler.mockReset();
    await cleanupTouchedTables(db);
  });

  it('records a group of mixed names once and hands each event to its own handler', async () => {
    await emitAppEvents([userCreated('u1'), segmentMembersAdded('s1'), userCreated('u2')]);

    expect(recordedGroups).toHaveLength(1);
    expect(recordedGroups[0].map((event) => event.name)).toEqual([
      'user.created',
      'segment.membersAdded',
      'user.created',
    ]);
    expect(new Set(recordedGroups[0].map((event) => event.id)).size).toBe(3);
    expect(userCreatedHandler.mock.calls.map(([event]) => event.data)).toEqual([
      { userId: 'u1', isGuest: false },
      { userId: 'u2', isGuest: false },
    ]);
    expect(segmentMembersAddedHandler).toHaveBeenCalledTimes(1);

    const eventIds = recordedGroups[0].map((event) => event.id);
    const rows = await db.appEvent.findMany({ where: { id: { in: eventIds } } });
    expect(rows.map((row) => row.id).sort()).toEqual([...eventIds].sort());
  });

  it('skips an emission whose name has no handler and dispatches the rest', async () => {
    await emitAppEvents([{ name: 'toString', data: {} } as never, userCreated('u1')]);

    expect(recordedGroups[0].map((event) => event.name)).toEqual(['user.created']);
    expect(userCreatedHandler).toHaveBeenCalledTimes(1);
  });

  it('records nothing for an empty group', async () => {
    await emitAppEvents([]);

    expect(recordedGroups).toHaveLength(0);
  });

  it('lets every sibling run and keeps the rows when one handler fails, then rejects', async () => {
    userCreatedHandler.mockImplementation(async () => {
      throw new Error('handler boom');
    });

    await expect(emitAppEvents([userCreated('u1'), segmentMembersAdded('s1')])).rejects.toThrow(
      'handler boom',
    );

    expect(segmentMembersAddedHandler).toHaveBeenCalledTimes(1);
    const eventIds = recordedGroups[0].map((event) => event.id);
    expect(await db.appEvent.count({ where: { id: { in: eventIds } } })).toBe(2);
  });

  it('holds the whole group until the transaction commits', async () => {
    await db.txn(async () => {
      await emitAppEvents([userCreated('u1'), segmentMembersAdded('s1')]);

      expect(recordedGroups).toHaveLength(0);
      expect(userCreatedHandler).not.toHaveBeenCalled();
    });

    expect(recordedGroups).toHaveLength(1);
    expect(recordedGroups[0]).toHaveLength(2);
    expect(userCreatedHandler).toHaveBeenCalledTimes(1);
    expect(segmentMembersAddedHandler).toHaveBeenCalledTimes(1);
  });
});
