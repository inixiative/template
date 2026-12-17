/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:observability, primitive:adapter
 * @uses primitive:appEvents, infrastructure:prisma
 */

import { db, maskSensitiveFieldsInPayload } from '@template/db';
import { makeBroadcastRegistry } from '@template/shared/adapter';
import { log } from '@template/shared/logger';
import type { AppEventPayload, ObserveAdapter } from '#/appEvents/types';

const createLogObserveAdapter = (): ObserveAdapter => ({
  record: (events) => {
    for (const event of events) {
      log.info(`appEvent ${event.name}`, {
        actor: event.actor,
        data: maskSensitiveFieldsInPayload(event.data),
      });
    }
    return Promise.resolve();
  },
});

const appEventPayloadToAppEventCreateInput = ({ id, name, actor, data }: AppEventPayload) => ({
  id,
  name,
  actorUserId: actor.actorUserId,
  actorSpoofUserId: actor.actorSpoofUserId,
  actorTokenId: actor.actorTokenId,
  actorJobName: actor.actorJobName,
  ipAddress: actor.ipAddress,
  userAgent: actor.userAgent,
  sourceInquiryId: actor.sourceInquiryId,
  integrationId: actor.integrationId,
  data: maskSensitiveFieldsInPayload(data) as object,
});

const createDbObserveAdapter = (): ObserveAdapter => ({
  record: async (events) => {
    await db.appEvent.createManyAndReturn({
      data: events.map(appEventPayloadToAppEventCreateInput),
      skipDuplicates: true,
    });
  },
});

export const observeRegistry = makeBroadcastRegistry<ObserveAdapter>();

observeRegistry.register('log', createLogObserveAdapter());
observeRegistry.register('db', createDbObserveAdapter());
