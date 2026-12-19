/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import {
  andCondition,
  andWhere,
  type Condition,
  type ConditionNode,
  check as checkCondition,
  conditionShape,
  executePrismaPlan,
  mapCondition,
  mapLeafSources,
  orCondition,
  toPrisma,
} from '@inixiative/json-rules';
import { db, type Prisma, resourceOfModel } from '@template/db';
import { PlatformRole, type Role } from '@template/db/generated/client/enums';
import { prismaMap } from '@template/db/generated/prismaMap';
import {
  BIND_NAME_BY_OWNER_MODEL,
  type BindableOwnerModel,
} from '@template/db/registries/polymorphicAxisPointsAt';
import { ActorModel } from '@template/permissions';
import {
  type ActorGrant,
  type ActorRequirement,
  resourceDelegationActions,
  schemaMap,
} from '@template/permissions/rebac';
import { roleHierarchy, roleToStandardAction } from '@template/permissions/roles/shared';
import { omit } from 'lodash-es';
import {
  activeUnexpiredTokenWhere,
  type DelegateOwnerClause,
  delegateAccessWhere,
  fetchDelegateTokenIds,
} from '#/lib/permissions/admittedActors/fetchDelegateTokenIds';

export type ActorCandidateIds = {
  userIds: Set<string>;
  tokenIds: Set<string>;
};

const KNOWN_ACTOR_PREFIXES = new Set<string>([
  'actor:Acting.',
  ...Object.values(ActorModel).map((model) => `actor:${model}.`),
]);

const STATIC_GRANT_OWNER_MODELS = new Map<string, BindableOwnerModel>(
  (Object.keys(BIND_NAME_BY_OWNER_MODEL) as BindableOwnerModel[]).map((ownerModel) => [
    resourceOfModel(ownerModel),
    ownerModel,
  ]),
);

const rolesHoldingAction = (resource: string, action: string): Role[] => {
  const delegatedActions = resourceDelegationActions(schemaMap, resource, action);
  return roleHierarchy.filter((role) => delegatedActions.has(roleToStandardAction(role)));
};

const addRoles = (map: Map<string, Set<Role>>, id: string, roles: readonly Role[]): void => {
  let set = map.get(id);
  if (!set) {
    set = new Set();
    map.set(id, set);
  }
  for (const role of roles) set.add(role);
};

const grantsOf = (requirement: ActorRequirement): ActorGrant[] => {
  if (typeof requirement === 'boolean') return [];
  if ('grant' in requirement) return [requirement.grant];
  if ('rule' in requirement) return [];
  if ('any' in requirement) return requirement.any.flatMap(grantsOf);
  if ('all' in requirement) return requirement.all.flatMap(grantsOf);
  const exhaustive: never = requirement;
  throw new Error(`Unhandled ActorRequirement branch: ${String(exhaustive)}`);
};

const grantFreeConditionOf = (requirement: ActorRequirement): Condition => {
  if (typeof requirement === 'boolean') return requirement;
  if ('grant' in requirement) return false;
  if ('rule' in requirement) return requirement.rule;
  if ('any' in requirement) return orCondition(requirement.any.map(grantFreeConditionOf));
  if ('all' in requirement) return andCondition(requirement.all.map(grantFreeConditionOf));
  const exhaustive: never = requirement;
  throw new Error(`Unhandled ActorRequirement branch: ${String(exhaustive)}`);
};

const actorPrefixOf = (path: string): string | null => {
  if (!path.startsWith('actor:')) return null;
  const dotIndex = path.indexOf('.');
  return dotIndex === -1 ? path : path.slice(0, dotIndex + 1);
};

const assertKnownActorPath = (path: string): void => {
  const prefix = actorPrefixOf(path);
  if (prefix && !KNOWN_ACTOR_PREFIXES.has(prefix)) {
    throw new Error(`Unhandled supplied actor path in requirement condition: ${path}`);
  }
};

const stripActorPrefix = (path: string, prefix: string): string =>
  path.startsWith(prefix) ? path.slice(prefix.length) : path;

const specializeActorCondition = (condition: Condition, actorModel: ActorModel): Condition => {
  if (typeof condition === 'boolean') return condition;
  const ownPrefix = `actor:${actorModel}.`;
  const actingData = { 'actor:Acting': { model: actorModel } };

  return mapCondition(condition, {
    after: (node): Condition => {
      const shape = conditionShape(node);
      if (shape === 'all') return andCondition(node.all as Condition[]);
      if (shape === 'any') return orCondition(node.any as Condition[]);
      if (shape === 'if') return true;
      if (shape !== 'field' && shape !== 'date') {
        throw new Error(`Unhandled condition shape in actor requirement specialization: ${shape}`);
      }

      const field = typeof node.field === 'string' ? node.field : undefined;
      if (field) assertKnownActorPath(field);

      let referencesOwn = Boolean(field?.startsWith(ownPrefix));
      let referencesOther = Boolean(field?.startsWith('actor:') && !field.startsWith(ownPrefix));

      // Inline `actor:Acting.model` when used on the value/path side so leaves like
      // `{ field: 'actor:Token.name', operator: 'equals', path: 'actor:Acting.model' }` compile directly.
      const rewritten: ConditionNode = mapLeafSources(
        field ? { ...node, field: stripActorPrefix(field, ownPrefix) } : node,
        (source) => {
          if (!('path' in source) || typeof source.path !== 'string') return source;
          assertKnownActorPath(source.path);
          if (source.path === 'actor:Acting.model') {
            return { ...omit(source, 'path'), value: actorModel };
          }
          if (source.path.startsWith(ownPrefix)) {
            referencesOwn = true;
            return { ...source, path: stripActorPrefix(source.path, ownPrefix) };
          }
          if (source.path.startsWith('actor:')) {
            referencesOther = true;
          }
          return source;
        },
      );

      if (!referencesOwn) {
        return checkCondition(node as Condition, actingData) === true;
      }
      // Mixed own + other actor comparison (e.g. flipped `actor:Acting.model === actor:Token.name`
      // or cross-actor `actor:User.id === actor:Token.userId`): over-approximate as `true`; Pass 2 `check()` confirms.
      if (referencesOther) return true;
      return rewritten as Condition;
    },
  });
};

const fetchActorConditionWhere = async (
  condition: Condition,
  actorModel: ActorModel,
): Promise<Record<string, unknown>> =>
  condition === true
    ? {}
    : executePrismaPlan(
        toPrisma(condition, { map: prismaMap, model: actorModel }),
        db as unknown as Record<string, object>,
      );

const fetchRuleOnlyActorCandidateIds = async (
  grantFreeCondition: Condition,
  includeUsers: boolean,
  includeTokens: boolean,
  now: Date,
): Promise<ActorCandidateIds> => {
  const candidateIds: ActorCandidateIds = { userIds: new Set(), tokenIds: new Set() };
  if (grantFreeCondition === false) return candidateIds;

  const [userRows, tokenRows] = await Promise.all([
    (async () => {
      if (!includeUsers) return [];
      const userCondition = specializeActorCondition(grantFreeCondition, ActorModel.User);
      if (userCondition === false) return [];
      const where = await fetchActorConditionWhere(userCondition, ActorModel.User);
      return db.user.findMany({ where, select: { id: true } });
    })(),
    (async () => {
      if (!includeTokens) return [];
      const tokenCondition = specializeActorCondition(grantFreeCondition, ActorModel.Token);
      if (tokenCondition === false) return [];
      const ruleWhere = await fetchActorConditionWhere(tokenCondition, ActorModel.Token);
      return db.token.findMany({
        where: andWhere([activeUnexpiredTokenWhere(now), ruleWhere]) as Prisma.TokenWhereInput,
        select: { id: true },
      });
    })(),
  ]);

  for (const row of userRows) candidateIds.userIds.add(row.id);
  for (const row of tokenRows) candidateIds.tokenIds.add(row.id);
  return candidateIds;
};

/**
 * Fetch candidate `User` and `Token` IDs from Pass 1's `ActorRequirement` (static grants,
 * grant-free `{ rule }` branches such as `actingAsTheRecordsIntegration`, and superadmins) in
 * batched Prisma queries with zero per-holder SQL.
 */
export const fetchRequirementActorCandidateIds = async (
  requirement: ActorRequirement,
  {
    includeUsers,
    includeTokens,
    includeSuperadmins,
    now,
  }: {
    includeUsers: boolean;
    includeTokens: boolean;
    includeSuperadmins: boolean;
    now: Date;
  },
): Promise<ActorCandidateIds> => {
  const candidateIds: ActorCandidateIds = { userIds: new Set(), tokenIds: new Set() };

  if (requirement === true) {
    await Promise.all([
      includeUsers
        ? db.user.findMany({ select: { id: true } }).then((rows) => {
            for (const row of rows) candidateIds.userIds.add(row.id);
          })
        : Promise.resolve(),
      includeTokens
        ? db.token
            .findMany({ where: activeUnexpiredTokenWhere(now), select: { id: true } })
            .then((rows) => {
              for (const row of rows) candidateIds.tokenIds.add(row.id);
            })
        : Promise.resolve(),
    ]);
    return candidateIds;
  }

  const superadminTask = includeSuperadmins
    ? (async () => {
        const superadmins = await db.user.findMany({
          where: { platformRole: PlatformRole.superadmin },
          select: { id: true },
        });
        if (superadmins.length === 0) return;
        const superadminIds = superadmins.map((user) => user.id);
        if (includeUsers) for (const id of superadminIds) candidateIds.userIds.add(id);
        if (includeTokens) {
          const superadminTokens = await db.token.findMany({
            where: {
              ...activeUnexpiredTokenWhere(now),
              ownerModel: 'User',
              userId: { in: superadminIds },
            },
            select: { id: true },
          });
          for (const token of superadminTokens) candidateIds.tokenIds.add(token.id);
        }
      })()
    : Promise.resolve();

  const grantFreeCondition = grantFreeConditionOf(requirement);
  const directUserGrantRoles = new Map<string, Set<Role>>();
  const organizationGrantRoles = new Map<string, Set<Role>>();
  const spaceGrantRoles = new Map<string, Set<Role>>();

  for (const grant of grantsOf(requirement)) {
    const ownerModel = STATIC_GRANT_OWNER_MODELS.get(grant.resource);
    if (!ownerModel) continue;
    if (grant.id === null) {
      throw new Error(
        `Resource-wide actor grant is unsupported: ${grant.resource}:${grant.action}`,
      );
    }
    const roles = rolesHoldingAction(grant.resource, grant.action);
    if (roles.length === 0) continue;
    switch (ownerModel) {
      case 'User':
        addRoles(directUserGrantRoles, grant.id, roles);
        break;
      case 'Organization':
        addRoles(organizationGrantRoles, grant.id, roles);
        break;
      case 'Space':
        addRoles(spaceGrantRoles, grant.id, roles);
        break;
      default: {
        const exhaustive: never = ownerModel;
        throw new Error(`Unhandled owner grant model: ${String(exhaustive)}`);
      }
    }
  }

  const [organizationUserRows, spaceUserRows, ruleOnlyActors] = await Promise.all([
    organizationGrantRoles.size > 0
      ? db.organizationUser.findMany({
          where: {
            organization: {},
            user: {},
            OR: [...organizationGrantRoles.entries()].map(([organizationId, roles]) => ({
              organizationId,
              role: { in: [...roles] },
            })),
          },
          select: { organizationId: true, userId: true },
        })
      : Promise.resolve([]),
    spaceGrantRoles.size > 0
      ? db.spaceUser.findMany({
          where: {
            space: { organization: {} },
            user: {},
            OR: [...spaceGrantRoles.entries()].map(([spaceId, roles]) => ({
              spaceId,
              role: { in: [...roles] },
            })),
          },
          select: { organizationId: true, spaceId: true, userId: true },
        })
      : Promise.resolve([]),
    fetchRuleOnlyActorCandidateIds(grantFreeCondition, includeUsers, includeTokens, now),
    superadminTask,
  ]);

  for (const userId of ruleOnlyActors.userIds) candidateIds.userIds.add(userId);
  for (const tokenId of ruleOnlyActors.tokenIds) candidateIds.tokenIds.add(tokenId);

  const effectiveUserGrantRoles = new Map<string, Set<Role>>();
  for (const [userId, roles] of directUserGrantRoles) {
    addRoles(effectiveUserGrantRoles, userId, [...roles]);
  }
  for (const row of organizationUserRows) {
    const roles = organizationGrantRoles.get(row.organizationId);
    if (roles) addRoles(effectiveUserGrantRoles, row.userId, [...roles]);
  }
  for (const row of spaceUserRows) {
    const roles = spaceGrantRoles.get(row.spaceId);
    if (roles) addRoles(effectiveUserGrantRoles, row.userId, [...roles]);
  }

  if (includeUsers) {
    for (const userId of effectiveUserGrantRoles.keys()) candidateIds.userIds.add(userId);
  }

  if (includeTokens) {
    const ownerClauses: DelegateOwnerClause[] = [];
    for (const [userId, roles] of effectiveUserGrantRoles) {
      ownerClauses.push({ ownerModel: 'User', userId, ...delegateAccessWhere([...roles]) });
    }
    for (const [organizationId, roles] of organizationGrantRoles) {
      ownerClauses.push({
        ownerModel: 'Organization',
        organizationId,
        ...delegateAccessWhere([...roles]),
      });
    }
    for (const [spaceId, roles] of spaceGrantRoles) {
      ownerClauses.push({ ownerModel: 'Space', spaceId, ...delegateAccessWhere([...roles]) });
    }
    for (const row of organizationUserRows) {
      const roles = organizationGrantRoles.get(row.organizationId);
      if (roles) {
        ownerClauses.push({
          ownerModel: 'OrganizationUser',
          organizationId: row.organizationId,
          userId: row.userId,
          ...delegateAccessWhere([...roles]),
        });
      }
    }
    for (const row of spaceUserRows) {
      const roles = spaceGrantRoles.get(row.spaceId);
      if (roles) {
        ownerClauses.push({
          ownerModel: 'SpaceUser',
          organizationId: row.organizationId,
          spaceId: row.spaceId,
          userId: row.userId,
          ...delegateAccessWhere([...roles]),
        });
      }
    }

    if (ownerClauses.length > 0) {
      const allRolesNeeded = new Set<Role>();
      for (const roleMap of [directUserGrantRoles, organizationGrantRoles, spaceGrantRoles]) {
        for (const roles of roleMap.values()) {
          for (const role of roles) allRolesNeeded.add(role);
        }
      }
      const tokenIds = await fetchDelegateTokenIds(ownerClauses, {
        now,
        integrationTokenRoles: [...allRolesNeeded],
      });
      for (const tokenId of tokenIds) candidateIds.tokenIds.add(tokenId);
    }
  }

  return candidateIds;
};
