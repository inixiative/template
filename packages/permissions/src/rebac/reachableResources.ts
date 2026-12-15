/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses none
 */
import { fieldOf } from '@inixiative/field-map';
import { endpointKey, parseEndpointKey } from '@inixiative/json-rules';
import type { ActionRule, SchemaMap } from '@template/permissions/rebac/types';

/**
 * Walk `schemaMap`'s permissions and relation hops starting from `rootResource` (and an optional
 * inline `extraRule`) to return every `map:Model` resource reachable during evaluation or
 * reflection — including resources reached inside `ListCheck.condition`.
 */
export const reachableResourcesFrom = (
  schemaMap: SchemaMap,
  rootResource: string,
  extraRule?: ActionRule,
): Set<string> => {
  const visited = new Set<string>();
  const queue: { resource: string; extra?: ActionRule }[] = [
    { resource: rootResource, extra: extraRule },
  ];

  const enqueueResource = (resource: string) => {
    if (!visited.has(resource)) queue.push({ resource });
  };

  const walkRule = (mapName: string, currentModel: string, rule: ActionRule | undefined) => {
    if (!rule || typeof rule !== 'object') return;
    const fieldMap = schemaMap.fieldMaps[mapName];
    if (!fieldMap) return;

    const ruleObject = rule as Record<string, unknown>;
    if (typeof ruleObject.rel === 'string') {
      let targetModel = currentModel;
      let resolved = true;
      for (const segment of ruleObject.rel.split('.')) {
        const field = fieldOf(fieldMap, targetModel, segment);
        if (field?.kind !== 'object') {
          resolved = false;
          break;
        }
        targetModel = field.type;
        enqueueResource(endpointKey({ fieldMap: mapName, model: targetModel }));
      }
      if (resolved && 'condition' in ruleObject) {
        walkRule(mapName, targetModel, ruleObject.condition as ActionRule);
      }
      return;
    }

    if (Array.isArray(ruleObject.any)) {
      for (const branch of ruleObject.any) walkRule(mapName, currentModel, branch as ActionRule);
    }
    if (Array.isArray(ruleObject.all)) {
      for (const branch of ruleObject.all) walkRule(mapName, currentModel, branch as ActionRule);
    }
    if (ruleObject.not) walkRule(mapName, currentModel, ruleObject.not as ActionRule);
  };

  while (queue.length > 0) {
    const entry = queue.shift();
    if (!entry) break;
    const { resource, extra } = entry;
    const alreadyVisited = visited.has(resource);
    if (!alreadyVisited) visited.add(resource);

    const { mapName, modelName } = parseEndpointKey(resource, '');
    if (!mapName || !modelName || !schemaMap.fieldMaps[mapName]) continue;

    if (!alreadyVisited) {
      const permissions = schemaMap.permissions[resource];
      if (permissions) {
        for (const actionRule of Object.values(permissions.actions)) {
          if (actionRule) walkRule(mapName, modelName, actionRule);
        }
      }
    }
    if (extra && typeof extra !== 'string') {
      walkRule(mapName, modelName, extra);
    }
  }

  return visited;
};
