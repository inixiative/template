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
import { db, type Prisma } from '@template/db';
import { PlatformRole, type Role } from '@template/db/generated/client/enums';
import { prismaMap } from '@template/db/generated/prismaMap';
import {
  type ActorGrant,
  type ActorRequirement,
  resourceDelegationActions,
  schemaMap,
} from '@template/permissions/rebac';
import { roleHierarchy, roleToStandardAction } from '@template/permissions/roles/shared';

export type ActorCandidateIds = {
  userIds: Set<string>;
  tokenIds: Set<string>;
};

export const activeTokenWhere = (now: Date): Prisma.TokenWhereInput => ({
  isActive: true,
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});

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

const collectGrants = (requirement: ActorRequirement, out: ActorGrant[]): void => {
  if (typeof requirement === 'boolean') return;
  if ('grant' in requirement) {
    out.push(requirement.grant);
    return;
  }
  if ('any' in requirement) {
    for (const branch of requirement.any) collectGrants(branch, out);
    return;
  }
  if ('all' in requirement) {
    for (const branch of requirement.all) collectGrants(branch, out);
  }
};

/** Fold `requirement` assuming no actor holds any static `{ grant }` — non-`false` means `{ rule }` alone can admit actors. */
const grantFreeConditionOf = (requirement: ActorRequirement): Condition => {
  if (typeof requirement === 'boolean') return requirement;
  if ('grant' in requirement) return false;
  if ('rule' in requirement) return requirement.rule;
  if ('any' in requirement) return orCondition(requirement.any.map(grantFreeConditionOf));
  if ('all' in requirement) return andCondition(requirement.all.map(grantFreeConditionOf));
  return false;
};

const stripActorPrefix = (ref: string, prefix: string): string =>
  ref.startsWith(prefix) ? ref.slice(prefix.length) : ref;

const specializeActorRule = (condition: Condition, actorModel: 'User' | 'Token'): Condition => {
  if (typeof condition === 'boolean') return condition;
  const ownPrefix = `actor:${actorModel}.`;
  const actingData = { 'actor:Acting': { model: actorModel } };

  return mapCondition(condition, {
    after: (node): Condition => {
      const shape = conditionShape(node);
      if (shape === 'all') return andCondition(node.all as Condition[]);
      if (shape === 'any') return orCondition(node.any as Condition[]);

      const field = typeof node.field === 'string' ? node.field : undefined;
      if (field?.startsWith('actor:Acting.')) {
        return checkCondition(node as Condition, actingData) === true;
      }
      if (field?.startsWith('actor:') && !field.startsWith(ownPrefix)) {
        return checkCondition(node as Condition, actingData) === true;
      }

      let referencesOtherActor = false;
      const rewritten: ConditionNode = mapLeafSources(
        field ? { ...node, field: stripActorPrefix(field, ownPrefix) } : node,
        (source) => {
          if ('path' in source && typeof source.path === 'string') {
            if (source.path.startsWith('actor:') && !source.path.startsWith(ownPrefix)) {
              referencesOtherActor = true;
            }
            return { ...source, path: stripActorPrefix(source.path, ownPrefix) };
          }
          return source;
        },
      );
      if (referencesOtherActor) return checkCondition(node as Condition, actingData) === true;
      return rewritten as Condition;
    },
  });
};

const discoverRuleOnlyActors = async (
  grantFree: Condition,
  wantUsers: boolean,
  wantTokens: boolean,
  now: Date,
  out: ActorCandidateIds,
): Promise<void> => {
  if (grantFree === false) return;
  const tasks: Promise<void>[] = [];

  if (wantUsers) {
    const userCond = specializeActorRule(grantFree, 'User');
    if (userCond !== false) {
      tasks.push(
        (async () => {
          const where =
            userCond === true
              ? {}
              : await executePrismaPlan(
                  toPrisma(userCond, { map: prismaMap, model: 'User' }),
                  db as unknown as Record<string, object>,
                );
          const rows = await db.user.findMany({ where, select: { id: true } });
          for (const row of rows) out.userIds.add(row.id);
        })(),
      );
    }
  }

  if (wantTokens) {
    const tokenCond = specializeActorRule(grantFree, 'Token');
    if (tokenCond !== false) {
      tasks.push(
        (async () => {
          const ruleWhere =
            tokenCond === true
              ? {}
              : await executePrismaPlan(
                  toPrisma(tokenCond, { map: prismaMap, model: 'Token' }),
                  db as unknown as Record<string, object>,
                );
          const rows = await db.token.findMany({
            where: andWhere([activeTokenWhere(now), ruleWhere]) as Prisma.TokenWhereInput,
            select: { id: true },
          });
          for (const row of rows) out.tokenIds.add(row.id);
        })(),
      );
    }
  }

  await Promise.all(tasks);
};

const delegatePermissionFilter = (roles: readonly Role[]): Prisma.IntegrationWhereInput =>
  roles.length === 0 ? { full: true } : { OR: [{ full: true }, { role: { in: [...roles] } }] };

/**
 * Discover candidate `User` and `Token` IDs from Pass 1's `ActorRequirement` (static grants,
 * grant-free `{ rule }` branches such as `actingAsTheRecordsIntegration`, and superadmins) in
 * batched Prisma queries with zero per-holder SQL.
 */
export const discoverRequirementActors = async (
  requirement: ActorRequirement,
  {
    wantUsers,
    wantTokens,
    includeSuperadmins,
    now,
  }: {
    wantUsers: boolean;
    wantTokens: boolean;
    includeSuperadmins: boolean;
    now: Date;
  },
): Promise<ActorCandidateIds> => {
  const out: ActorCandidateIds = { userIds: new Set(), tokenIds: new Set() };

  // Superadmins (Users + User-owned Tokens of superadmins, matching fetchTokenContext + installPermissionsFor)
  const superadminTask = includeSuperadmins
    ? (async () => {
        const superadmins = await db.user.findMany({
          where: { platformRole: PlatformRole.superadmin },
          select: { id: true },
        });
        if (superadmins.length === 0) return;
        const superadminIds = superadmins.map((u) => u.id);
        if (wantUsers) for (const id of superadminIds) out.userIds.add(id);
        if (wantTokens) {
          const superadminTokens = await db.token.findMany({
            where: {
              ...activeTokenWhere(now),
              ownerModel: 'User',
              userId: { in: superadminIds },
            },
            select: { id: true },
          });
          for (const token of superadminTokens) out.tokenIds.add(token.id);
        }
      })()
    : Promise.resolve();

  if (requirement === true) {
    await Promise.all([
      superadminTask,
      wantUsers
        ? db.user.findMany({ select: { id: true } }).then((rows) => {
            for (const row of rows) out.userIds.add(row.id);
          })
        : Promise.resolve(),
      wantTokens
        ? db.token.findMany({ where: activeTokenWhere(now), select: { id: true } }).then((rows) => {
            for (const row of rows) out.tokenIds.add(row.id);
          })
        : Promise.resolve(),
    ]);
    return out;
  }

  const grantFree = grantFreeConditionOf(requirement);
  const grants: ActorGrant[] = [];
  collectGrants(requirement, grants);

  const userGrantRoles = new Map<string, Set<Role>>();
  const orgGrantRoles = new Map<string, Set<Role>>();
  const spaceGrantRoles = new Map<string, Set<Role>>();

  for (const grant of grants) {
    if (grant.id === null) continue;
    const roles = rolesHoldingAction(grant.resource, grant.action);
    if (roles.length === 0) continue;
    if (grant.resource === 'db:User') addRoles(userGrantRoles, grant.id, roles);
    else if (grant.resource === 'db:Organization') addRoles(orgGrantRoles, grant.id, roles);
    else if (grant.resource === 'db:Space') addRoles(spaceGrantRoles, grant.id, roles);
  }

  const [orgMemberRows, spaceMemberRows] = await Promise.all([
    orgGrantRoles.size > 0
      ? db.organizationUser.findMany({
          where: {
            organization: {},
            user: {},
            OR: [...orgGrantRoles.entries()].map(([organizationId, roles]) => ({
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
    discoverRuleOnlyActors(grantFree, wantUsers, wantTokens, now, out),
    superadminTask,
  ]);

  const grantUserRoles = new Map<string, Set<Role>>(userGrantRoles);
  for (const row of orgMemberRows) {
    const roles = orgGrantRoles.get(row.organizationId);
    if (roles) addRoles(grantUserRoles, row.userId, [...roles]);
  }
  for (const row of spaceMemberRows) {
    const roles = spaceGrantRoles.get(row.spaceId);
    if (roles) addRoles(grantUserRoles, row.userId, [...roles]);
  }

  if (wantUsers) {
    for (const userId of grantUserRoles.keys()) out.userIds.add(userId);
  }

  if (wantTokens) {
    const ownerClauses: Prisma.IntegrationWhereInput[] = [];
    for (const [userId, roles] of grantUserRoles) {
      ownerClauses.push({
        ownerModel: 'User',
        userId,
        ...delegatePermissionFilter([...roles]),
      });
    }
    for (const [organizationId, roles] of orgGrantRoles) {
      ownerClauses.push({
        ownerModel: 'Organization',
        organizationId,
        ...delegatePermissionFilter([...roles]),
      });
    }
    for (const [spaceId, roles] of spaceGrantRoles) {
      ownerClauses.push({
        ownerModel: 'Space',
        spaceId,
        ...delegatePermissionFilter([...roles]),
      });
    }
    for (const row of orgMemberRows) {
      const roles = orgGrantRoles.get(row.organizationId);
      if (roles) {
        ownerClauses.push({
          ownerModel: 'OrganizationUser',
          organizationId: row.organizationId,
          userId: row.userId,
          ...delegatePermissionFilter([...roles]),
        });
      }
    }
    for (const row of spaceMemberRows) {
      const roles = spaceGrantRoles.get(row.spaceId);
      if (roles) {
        ownerClauses.push({
          ownerModel: 'SpaceUser',
          organizationId: row.organizationId,
          spaceId: row.spaceId,
          userId: row.userId,
          ...delegatePermissionFilter([...roles]),
        });
      }
    }

    if (ownerClauses.length > 0) {
      const allRolesNeeded = new Set<Role>();
      for (const roles of grantUserRoles.values()) for (const r of roles) allRolesNeeded.add(r);
      for (const roles of orgGrantRoles.values()) for (const r of roles) allRolesNeeded.add(r);
      for (const roles of spaceGrantRoles.values()) for (const r of roles) allRolesNeeded.add(r);

      const integrations = await db.integration.findMany({
        where: { OR: ownerClauses },
        select: { id: true },
      });
      const tokenClauses: Prisma.TokenWhereInput[] = [
        ...(ownerClauses as Prisma.TokenWhereInput[]),
        ...(integrations.length > 0
          ? [
              {
                ownerModel: 'Integration' as const,
                integrationId: { in: integrations.map((i) => i.id) },
                ...(delegatePermissionFilter([...allRolesNeeded]) as Prisma.TokenWhereInput),
              },
            ]
          : []),
      ];
      const tokens = await db.token.findMany({
        where: {
          AND: [activeTokenWhere(now), { OR: tokenClauses }],
        },
        select: { id: true },
      });
      for (const token of tokens) out.tokenIds.add(token.id);
    }
  }

  return out;
};
