/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import type { Condition } from '@inixiative/json-rules';
import {
  type AdmittedRecordsOptions,
  type AdmittedRecordsSubject,
  makeRebacAdmittedRecords,
} from '@inixiative/permissions';
import type { AccessorName } from '@template/db';
import { resourceOfModel } from '@template/db/utils/modelNames';
import type { Permix } from '@template/permissions/client';
import { mergeActorBridgeData } from '@template/permissions/rebac/actorBridgeData';
import { schemaMap } from '@template/permissions/rebac/schema';
import type { ActionRule, SchemaMap } from '@template/permissions/rebac/types';

export type AdmittedRecordsCallOptions = Omit<AdmittedRecordsSubject, 'resource'>;

export const makeAdmittedRecords = (
  schemaMapOfTheReflection: SchemaMap,
  options?: AdmittedRecordsOptions,
) => {
  const rebacAdmittedRecords = makeRebacAdmittedRecords(schemaMapOfTheReflection, options);
  return (
    permix: Permix,
    model: AccessorName,
    actionOrRule: ActionRule,
    callOptions?: AdmittedRecordsCallOptions,
  ): Condition =>
    rebacAdmittedRecords(
      permix,
      {
        ...callOptions,
        resource: resourceOfModel(model),
        bridgeData: mergeActorBridgeData(permix, callOptions?.bridgeData),
      },
      actionOrRule,
    );
};

export const admittedRecords = makeAdmittedRecords(schemaMap);
