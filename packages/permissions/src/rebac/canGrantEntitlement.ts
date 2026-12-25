/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses none
 */
import {
  type EntitlementEntry,
  makeCanGrantEntitlement,
  type PermixLike,
} from '@inixiative/permissions';
import { schemaMap } from '@template/permissions/rebac/schema';
import { additionalRulesForHydratedRecord } from '@template/permissions/rebac/storedPermissionRules';

const rebacCanGrantEntitlement = makeCanGrantEntitlement(schemaMap);

export const canGrantEntitlement = (
  permix: PermixLike,
  entry: EntitlementEntry,
  pseudoRecord: Record<string, unknown>,
): boolean => {
  const additionalRules = additionalRulesForHydratedRecord(schemaMap, entry.resource, pseudoRecord);
  return rebacCanGrantEntitlement(permix, entry, pseudoRecord, additionalRules);
};
