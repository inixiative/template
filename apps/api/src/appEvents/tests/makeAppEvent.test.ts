import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import { cleanupTouchedTables } from '@template/db/test';
import { makeAppEvent } from '#/appEvents/makeAppEvent';
import type { AppEventPayload } from '#/appEvents/types';

const createEvent = (name: string, data: Record<string, unknown>): AppEventPayload => ({
  id: Bun.randomUUIDv7(),
  name,
  actor: {
    actorUserId: 'user-1',
    actorSpoofUserId: null,
    actorTokenId: null,
    actorJobName: null,
    ipAddress: '127.0.0.1',
    userAgent: 'test',
    sourceInquiryId: null,
    integrationId: null,
  },
  data,
});

describe('makeAppEvent', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('returns a handler function', () => {
    expect(typeof makeAppEvent({})).toBe('function');
  });

  describe('email', () => {
    it('invokes the email selector with the event data', async () => {
      let received: unknown;
      const handler = makeAppEvent({
        email: (data) => {
          received = data;
          return [{ template: 'welcome', data: { userId: 'nobody' } }];
        },
      });

      await handler(createEvent('test', { key: 'val' }));

      expect(received).toEqual({ key: 'val' });
    });

    it('skips when the selector returns null', async () => {
      let calls = 0;
      const handler = makeAppEvent({
        email: () => {
          calls += 1;
          return null;
        },
      });

      await handler(createEvent('test', {}));

      expect(calls).toBe(1);
    });
  });

  describe('websocket', () => {
    it('invokes the websocket selector with the event data', async () => {
      let received: unknown;
      const handler = makeAppEvent({
        websocket: (data) => {
          received = data;
          return [
            {
              kind: 'channels',
              target: { channels: ['test'] },
              message: { data: { category: 'query', action: 'refetch', key: { _id: 'test' } } },
            },
          ];
        },
      });

      await handler(createEvent('test', { key: 'val' }));

      expect(received).toEqual({ key: 'val' });
    });
  });

  describe('cb', () => {
    it('calls all callbacks with the event data', async () => {
      const seen: unknown[] = [];
      const handler = makeAppEvent({
        cb: [async (data) => void seen.push(data), async (data) => void seen.push(data)],
      });

      await handler(createEvent('test', { x: 1 }));

      expect(seen).toEqual([{ x: 1 }, { x: 1 }]);
    });
  });

  describe('channel isolation', () => {
    it('one channel failing does not prevent others from running, but still rejects', async () => {
      let cbRan = false;
      const handler = makeAppEvent({
        email: () => {
          throw new Error('email boom');
        },
        cb: [
          async () => {
            cbRan = true;
          },
        ],
      });

      await expect(handler(createEvent('test', {}))).rejects.toThrow('email boom');
      expect(cbRan).toBe(true);
    });

    it('waits for sibling channels before rejecting', async () => {
      const callOrder: string[] = [];
      const handler = makeAppEvent({
        cb: [
          async () => {
            throw new Error('cb boom');
          },
          async () => {
            await new Promise((resolve) => setTimeout(resolve, 10));
            callOrder.push('slow sibling');
          },
        ],
      });

      await expect(handler(createEvent('test', {}))).rejects.toThrow('cb boom');
      expect(callOrder).toEqual(['slow sibling']);
    });
  });

  describe('empty handler', () => {
    it('completes without error when no channels defined', async () => {
      await makeAppEvent({})(createEvent('test', {}));
    });
  });
});
