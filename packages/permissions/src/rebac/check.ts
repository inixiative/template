/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { makeRebacCheck, makeRebacPaths } from '@inixiative/permissions';
import type { AccessorName, HydratedRecord } from '@template/db';
import { resourceOfModel } from '@template/db/utils/modelNames';
import type { Permix } from '@template/permissions/client';
import { mergeActorBridgeData } from '@template/permissions/rebac/actorBridgeData';
import { schemaMap } from '@template/permissions/rebac/schema';
import { additionalRulesForHydratedRecord } from '@template/permissions/rebac/storedPermissionRules';
import type { ActionRule, SchemaMap } from '@template/permissions/rebac/types';

const makeRecordWalk =
  <Result>(
    schemaMapOfTheCheck: SchemaMap,
    walk: (...input: Parameters<ReturnType<typeof makeRebacCheck>>) => Result,
  ) =>
  (
    permix: Permix,
    model: AccessorName,
    record: HydratedRecord,
    actionOrRule: ActionRule,
    bridgeData?: Record<string, Record<string, unknown>[]>,
  ): Result => {
    const resource = resourceOfModel(model);
    const additionalRules = additionalRulesForHydratedRecord(schemaMapOfTheCheck, resource, record);
    return walk(
      permix,
      {
        resource,
        record,
        bridgeData: mergeActorBridgeData(permix, bridgeData),
        ...(additionalRules ? { additionalRules } : {}),
      },
      actionOrRule,
    );
  };

export const makeCheck = (schemaMapOfTheCheck: SchemaMap) =>
  makeRecordWalk(schemaMapOfTheCheck, makeRebacCheck(schemaMapOfTheCheck));
export const check = makeCheck(schemaMap);
export const recordAdmissions = makeRecordWalk(schemaMap, makeRebacPaths(schemaMap));
