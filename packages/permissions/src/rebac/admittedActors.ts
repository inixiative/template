/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { type AdmittedActors, makeRebacAdmittedActors } from '@inixiative/permissions';
import type { AccessorName, HydratedRecord } from '@template/db';
import { resourceOfModel } from '@template/db/utils/modelNames';
import { defaultClockBridgeData } from '@template/permissions/rebac/actorBridgeData';
import { schemaMap } from '@template/permissions/rebac/schema';
import { additionalRulesForHydratedRecord } from '@template/permissions/rebac/storedPermissionRules';
import type { ActionRule, SchemaMap } from '@template/permissions/rebac/types';

export const makeAdmittedActors = (schemaMapOfTheReflection: SchemaMap) => {
  const rebacAdmittedActors = makeRebacAdmittedActors(schemaMapOfTheReflection);
  return (
    model: AccessorName,
    record: HydratedRecord,
    actionOrRule: ActionRule,
    bridgeData?: Record<string, Record<string, unknown>[]>,
  ): AdmittedActors => {
    const resource = resourceOfModel(model);
    const additionalRules = additionalRulesForHydratedRecord(
      schemaMapOfTheReflection,
      resource,
      record,
    );
    return rebacAdmittedActors(
      {
        resource,
        record,
        bridgeData: { ...defaultClockBridgeData(), ...bridgeData },
        ...(additionalRules ? { additionalRules } : {}),
      },
      actionOrRule,
    );
  };
};

export const admittedActors = makeAdmittedActors(schemaMap);
