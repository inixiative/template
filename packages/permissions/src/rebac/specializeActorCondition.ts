/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import {
  andCondition,
  type Condition,
  type ConditionNode,
  check as checkCondition,
  conditionShape,
  endpointKey,
  mapCondition,
  mapLeafSources,
  Operator,
  orCondition,
  parseEndpointKey,
  pathSegments,
  toPrisma,
  UsageError,
} from '@inixiative/json-rules';
import { prismaMap } from '@template/db/generated/prismaMap';
import type { ActorModel } from '@template/permissions/client';
import {
  ACTOR_ACTING_KEY,
  MANAGED_ACTOR_BRIDGE_KEY_SET,
} from '@template/permissions/rebac/actorBridgeData';
import { omit } from 'es-toolkit';

type SuppliedPath = { head: string; localPath: string };

const IDENTIFIER_SEGMENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const formatPathSegment = (segment: string, index: number): string => {
  if (!IDENTIFIER_SEGMENT.test(segment)) return `[${JSON.stringify(segment)}]`;
  return index === 0 ? segment : `.${segment}`;
};

const joinPathSegments = (segments: readonly string[]): string =>
  segments.map(formatPathSegment).join('');

const parseSuppliedPath = (path: string): SuppliedPath | null => {
  const [head = '', ...rest] = pathSegments(path);
  const { mapName } = parseEndpointKey(head, '');
  if (!mapName) return null;
  if (rest.length === 0 || !MANAGED_ACTOR_BRIDGE_KEY_SET.has(head)) {
    throw new Error(`Unhandled supplied path in actor requirement condition: ${path}`);
  }
  return { head, localPath: joinPathSegments(rest) };
};

const isActingModelPath = (supplied: SuppliedPath | null): boolean =>
  supplied?.head === ACTOR_ACTING_KEY && supplied.localPath === 'model';

const isPrismaCompilableLeaf = (node: ConditionNode, actorModel: ActorModel): boolean => {
  try {
    toPrisma(node as Condition, { map: prismaMap, model: actorModel });
    return true;
  } catch (error) {
    if (error instanceof UsageError) throw error;
    return false;
  }
};

export const specializeActorCondition = (
  condition: Condition,
  actorModel: ActorModel,
): Condition => {
  if (typeof condition === 'boolean') return condition;
  const ownEndpoint = endpointKey({ fieldMap: 'actor', model: actorModel });
  const actingData = { [ACTOR_ACTING_KEY]: { model: actorModel } };

  return mapCondition(condition, {
    after: (node): Condition => {
      const shape = conditionShape(node);
      if (shape === 'all') return andCondition(node.all as Condition[]);
      if (shape === 'any') return orCondition(node.any as Condition[]);
      if (shape !== 'field' && shape !== 'date') {
        throw new Error(`Unhandled condition shape in actor requirement specialization: ${shape}`);
      }

      const field = typeof node.field === 'string' ? node.field : undefined;
      const fieldSupplied = field ? parseSuppliedPath(field) : null;
      const fieldIsActingModel = isActingModelPath(fieldSupplied);

      let referencesOwn = fieldSupplied?.head === ownEndpoint;
      let referencesOther = Boolean(fieldSupplied && fieldSupplied.head !== ownEndpoint);
      let referencesAnySupplied = Boolean(fieldSupplied);
      let ownPathFromSource: string | null = null;

      const rewritten: ConditionNode = mapLeafSources(
        fieldSupplied?.head === ownEndpoint ? { ...node, field: fieldSupplied.localPath } : node,
        (source) => {
          if (!('path' in source) || typeof source.path !== 'string') return source;
          const sourceSupplied = parseSuppliedPath(source.path);
          if (!sourceSupplied) {
            throw new Error(
              `Unexpected non-supplied path in actor requirement condition: ${source.path}`,
            );
          }
          referencesAnySupplied = true;
          if (isActingModelPath(sourceSupplied)) {
            return { ...omit(source, ['path']), value: actorModel };
          }
          if (sourceSupplied.head === ownEndpoint) {
            referencesOwn = true;
            ownPathFromSource = sourceSupplied.localPath;
            return { ...source, path: sourceSupplied.localPath };
          }
          referencesOther = true;
          return source;
        },
      );

      if (!referencesAnySupplied) {
        throw new Error('Unexpected non-supplied leaf in actor requirement condition');
      }
      if (!referencesOwn) return checkCondition(node as Condition, actingData) === true;

      if (
        fieldIsActingModel &&
        ownPathFromSource &&
        node.offset === undefined &&
        (node.operator === Operator.equals || node.operator === Operator.notEquals)
      ) {
        const flipped: ConditionNode = {
          ...omit(rewritten, ['path']),
          field: ownPathFromSource,
          value: actorModel,
        };
        return isPrismaCompilableLeaf(flipped, actorModel) ? (flipped as Condition) : true;
      }

      if (referencesOther) return true;
      return isPrismaCompilableLeaf(rewritten, actorModel) ? (rewritten as Condition) : true;
    },
  });
};
