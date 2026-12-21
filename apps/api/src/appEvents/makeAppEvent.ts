/**
 * @atlas
 * @kind constructor
 * @partOf primitive:appEvents
 * @uses primitive:websockets
 * @constructs appEventHandler
 */
import { db } from '@template/db';
import { throwIfFailures } from '@template/shared/utils';
import { deliverEmailHandoffs } from '#/appEvents/channels/email';
import { deliverWSHandoffs } from '#/appEvents/channels/websocket';
import type { AppEventHandlerDefinition, AppEventPayload } from '#/appEvents/types';

export type AppEventHandlerFn = (event: AppEventPayload) => Promise<void>;

export const makeAppEvent = <T>(handler: AppEventHandlerDefinition<T>): AppEventHandlerFn => {
  return async (event: AppEventPayload) => {
    const data = event.data as T;
    const tasks: (() => Promise<unknown>)[] = [];

    // Flatten each handoff into its own task so the outer Promise.allSettled
    // isolates per-handoff failures — one bad email recipient doesn't fail the
    // sibling emails for this event. A synchronous throw from the selector is
    // captured as a single rejection so it can't bubble before sibling channels
    // enqueue.
    if (handler.email) {
      try {
        const handoffs = handler.email(data) ?? [];
        for (const h of handoffs) tasks.push(() => deliverEmailHandoffs(event, [h]));
      } catch (err) {
        tasks.push(() => Promise.reject(err));
      }
    }

    if (handler.websocket) {
      try {
        const handoffs = handler.websocket(data) ?? [];
        for (const h of handoffs) tasks.push(() => deliverWSHandoffs([h]));
      } catch (err) {
        tasks.push(() => Promise.reject(err));
      }
    }

    if (handler.cb) {
      for (const callback of handler.cb) {
        tasks.push(async () => callback(data));
      }
    }

    const results = await db.parallel(tasks, { resolution: 'allSettled' });
    throwIfFailures(
      'app event channel failed',
      results.filter((result) => result.status === 'rejected').map((result) => result.reason),
    );
  };
};
