/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses none
 */
import { endpointKey } from '@inixiative/json-rules';
import { ActorModel, type Permix } from '@template/permissions/client';
import { omit } from 'es-toolkit';

const ACTOR_CLOCK_KEY = endpointKey({ fieldMap: 'actor', model: 'Clock' });

export const ACTOR_ACTING_KEY = endpointKey({ fieldMap: 'actor', model: 'Acting' });

const MANAGED_ACTOR_BRIDGE_KEYS: readonly string[] = [
  ACTOR_ACTING_KEY,
  ...Object.values(ActorModel).map((model) => endpointKey({ fieldMap: 'actor', model })),
];

export const MANAGED_ACTOR_BRIDGE_KEY_SET: ReadonlySet<string> = new Set(MANAGED_ACTOR_BRIDGE_KEYS);

export const clockNowOf = (bridgeData?: Record<string, Record<string, unknown>[]>): Date => {
  const clockNow = bridgeData?.[ACTOR_CLOCK_KEY]?.[0]?.now;
  return clockNow instanceof Date ? clockNow : new Date();
};

export const defaultClockBridgeData = (
  now: Date = new Date(),
): Record<string, Record<string, unknown>[]> => ({
  [ACTOR_CLOCK_KEY]: [{ now }],
});

export const omitManagedActorBridgeData = (
  bridgeData?: Record<string, Record<string, unknown>[]>,
): Record<string, Record<string, unknown>[]> => omit(bridgeData ?? {}, MANAGED_ACTOR_BRIDGE_KEYS);

export const mergeActorBridgeData = (
  permix: Permix,
  bridgeData?: Record<string, Record<string, unknown>[]>,
): Record<string, Record<string, unknown>[]> => {
  const actor = permix.getActor();
  return {
    ...defaultClockBridgeData(),
    ...bridgeData,
    ...(actor
      ? {
          [ACTOR_ACTING_KEY]: [{ model: actor.model }],
          [endpointKey({ fieldMap: 'actor', model: actor.model })]: [actor.record],
        }
      : {}),
  };
};
