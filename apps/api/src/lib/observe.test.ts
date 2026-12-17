import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import { nullAuditActor } from '@template/db/lib/auditActorContext';
import { cleanupTouchedTables } from '@template/db/test';
import type { AppEventPayload } from '#/appEvents/types';
import { observeRegistry } from '#/lib/observe';

const createEvent = (data: Record<string, unknown>): AppEventPayload => ({
  id: Bun.randomUUIDv7(),
  name: 'test',
  actor: { ...nullAuditActor, actorUserId: 'user-1', ipAddress: '127.0.0.1' },
  data,
});

describe('db observe adapter', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('writes one AppEvent row per event with its actor', async () => {
    const events = [createEvent({ position: 1 }), createEvent({ position: 2 })];

    await observeRegistry.get('db').record(events);

    const rows = await db.appEvent.findMany({ where: { name: 'test' }, orderBy: { id: 'asc' } });
    expect(rows.map((row) => row.id)).toEqual(events.map((event) => event.id));
    expect(rows.map((row) => row.data)).toEqual([{ position: 1 }, { position: 2 }]);
    expect(rows[0].actorUserId).toBe('user-1');
    expect(rows[0].ipAddress).toBe('127.0.0.1');
  });

  it('leaves one row when the same envelope is recorded twice', async () => {
    const event = createEvent({ foo: 'db' });

    await observeRegistry.get('db').record([event]);
    await observeRegistry.get('db').record([event]);

    const rows = await db.appEvent.findMany({ where: { name: 'test' } });
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(event.id);
  });

  it('masks sensitive keys anywhere in the persisted payload', async () => {
    await observeRegistry
      .get('db')
      .record([createEvent({ userId: 'u1', keyHash: 'super-secret', nested: { password: 'p' } })]);

    const rows = await db.appEvent.findMany({ where: { name: 'test' } });
    expect(rows[0].data).toEqual({
      userId: 'u1',
      keyHash: '[MASKED]',
      nested: { password: '[MASKED]' },
    });
  });

  it('records a group larger than one statement can bind', async () => {
    const events = Array.from({ length: 10_000 }, (_unused, position) => createEvent({ position }));

    await observeRegistry.get('db').record(events);

    expect(await db.appEvent.count({ where: { name: 'test' } })).toBe(10_000);
  });
});
