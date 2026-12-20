import { afterEach, describe, expect, it } from 'bun:test';
import { DateOperator, Operator } from '@inixiative/json-rules';
import {
  type AccessorName,
  db,
  type HydratedRecord,
  hydrate,
  hydrateMany,
  includeTargetEntitlements,
  type OrganizationUserWithEntitlements,
  type SpaceUserWithEntitlements,
  type WithTargetEntitlements,
} from '@template/db';
import type { Token, User } from '@template/db/generated/client/client';
import { PlatformRole } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createContact,
  createIntegration,
  createIntegrationResource,
  createOrganization,
  createOrganizationUser,
  createProject,
  createSpace,
  createSpaceUser,
  createToken,
  createUser,
} from '@template/db/test';
import { ActorModel } from '@template/permissions';
import { createPermissions } from '@template/permissions/client';
import { type ActionRule, check } from '@template/permissions/rebac';
import { actingAsTheRecordsIntegration } from '@template/permissions/rebac/rebacSchemaRules';
import { isTokenOwnerPresent } from '#/lib/context/fetchTokenContext';
import type { TokenWithRelations } from '#/lib/context/types';
import { activeUnexpiredTokenWhere } from '#/lib/permissions/admittedActors/activeUnexpiredTokenWhere';
import { fetchAdmittedActors } from '#/lib/permissions/admittedActors/fetchAdmittedActors';
import { permissionsOfDelegateOwner } from '#/lib/permissions/ownerPermissions';
import { installPermissionsFor } from '#/lib/permissions/userPermissions';

const fetchGroundTruthAdmittedActors = async (
  model: AccessorName,
  record: HydratedRecord,
  actionOrRule: ActionRule,
  options?: {
    bridgeData?: Record<string, Record<string, unknown>[]>;
  },
): Promise<{ userIds: string[]; tokenIds: string[] }> =>
  db.withoutDeleted(async () => {
    const hydratedRecord = await hydrate(model, record);
    const now =
      options?.bridgeData?.['actor:Clock']?.[0]?.now instanceof Date
        ? (options.bridgeData['actor:Clock'][0].now as Date)
        : new Date();
    const fixedBridgeData: Record<string, Record<string, unknown>[]> = {
      ...options?.bridgeData,
      'actor:Clock': [{ now }],
    };

    const allUsers = await db.user.findMany();
    const allOrganizationUsers = (await db.organizationUser.findMany({
      where: { organization: {} },
      include: includeTargetEntitlements('OrganizationUser'),
    })) as OrganizationUserWithEntitlements[];
    const allSpaceUsers = (await db.spaceUser.findMany({
      where: { space: {} },
      include: includeTargetEntitlements('SpaceUser'),
    })) as SpaceUserWithEntitlements[];

    const userIds: string[] = [];
    for (const user of allUsers) {
      const permix = createPermissions();
      await installPermissionsFor(permix, {
        user,
        token: null,
        organizationUsers: allOrganizationUsers.filter((member) => member.userId === user.id),
        spaceUsers: allSpaceUsers.filter((member) => member.userId === user.id),
      });
      permix.setSuperadmin(false);
      if (check(permix, model, hydratedRecord, actionOrRule, fixedBridgeData)) {
        userIds.push(user.id);
      }
    }

    const tokens = (await db.token.findMany({
      where: activeUnexpiredTokenWhere(now),
      include: includeTargetEntitlements('Token'),
    })) as WithTargetEntitlements<Token>[];
    const hydratedTokens = (await hydrateMany('token', tokens)) as unknown as TokenWithRelations[];
    const userById = new Map<string, User>(allUsers.map((user) => [user.id, user]));

    const tokenIds: string[] = [];
    for (const token of hydratedTokens) {
      if (!isTokenOwnerPresent(token)) continue;
      const tokenUser =
        token.ownerModel === 'User' && token.userId ? (userById.get(token.userId) ?? null) : null;
      const permix = createPermissions();
      await installPermissionsFor(permix, {
        user: tokenUser,
        token,
        organizationUsers: tokenUser
          ? allOrganizationUsers.filter((member) => member.userId === tokenUser.id)
          : [],
        spaceUsers: tokenUser
          ? allSpaceUsers.filter((member) => member.userId === tokenUser.id)
          : [],
      });
      permix.setSuperadmin(false);
      if (check(permix, model, hydratedRecord, actionOrRule, fixedBridgeData)) {
        tokenIds.push(token.id);
      }
    }

    return { userIds: userIds.sort(), tokenIds: tokenIds.sort() };
  });

const expectFullParity = async (
  label: string,
  model: AccessorName,
  record: HydratedRecord,
  actionOrRule: ActionRule,
  options?: {
    bridgeData?: Record<string, Record<string, unknown>[]>;
  },
) => {
  const now = new Date();
  const bridgeData = { 'actor:Clock': [{ now }], ...options?.bridgeData };
  const [actual, expected] = await Promise.all([
    fetchAdmittedActors(model, record, actionOrRule, { bridgeData }),
    fetchGroundTruthAdmittedActors(model, record, actionOrRule, { bridgeData }),
  ]);
  expect(
    actual.users.map((user) => user.id),
    `${label} users`,
  ).toEqual(expected.userIds);
  expect(
    actual.tokens.map((token) => token.id),
    `${label} tokens`,
  ).toEqual(expected.tokenIds);
  return actual;
};

describe('fetchAdmittedActors two-pass batched resolution', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('matches ground-truth check() across full vs capped delegates, entitlements, superadmins, soft deletes, tenant isolation, and revocation', async () => {
    const { entity: organizationA } = await createOrganization();
    const { entity: organizationB } = await createOrganization();
    const { entity: spaceA } = await createSpace({}, { organization: organizationA });

    const { entity: superadmin } = await createUser({ platformRole: PlatformRole.superadmin });
    const { entity: superadminUserToken } = await createToken({
      ownerModel: 'User',
      userId: superadmin.id,
      role: null,
      full: false,
    });
    const { entity: superadminOrganizationUser } = await createOrganizationUser(
      { role: 'viewer' },
      { organization: organizationB, user: superadmin },
    );
    const { entity: superadminOrganizationUserToken } = await createToken({
      ownerModel: 'OrganizationUser',
      organizationId: organizationB.id,
      userId: superadmin.id,
      role: 'viewer',
      full: false,
    });
    expect(superadminOrganizationUser.id).toBeTruthy();

    const { entity: organizationOwnerUserA, context: ownerContextA } = await createOrganizationUser(
      { role: 'owner' },
      { organization: organizationA },
    );
    const { entity: viewerOrganizationUserA, context: viewerContextA } =
      await createOrganizationUser({ role: 'viewer' }, { organization: organizationA });
    const { entity: strangerOrganizationUserB } = await createOrganizationUser(
      { role: 'owner' },
      { organization: organizationB },
    );
    expect(strangerOrganizationUserB.id).toBeTruthy();

    const { entity: privateProject } = await createProject({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      readAccess: 'private',
      operateAccess: 'private',
    });
    const { entity: publicProject } = await createProject({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      readAccess: 'public',
      operateAccess: 'private',
    });
    const { entity: otherProject } = await createProject({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      readAccess: 'private',
      operateAccess: 'private',
    });

    const { entity: entitledViewerOrganizationUser, context: entitledViewerContext } =
      await createOrganizationUser(
        {
          role: 'viewer',
          entitlements: [
            {
              sourceModel: 'Project',
              sourceId: privateProject.id,
              resource: 'Project',
              actions: ['read'],
            },
          ],
        },
        { organization: organizationA },
      );
    const { entity: fullUserToken } = await createToken({
      ownerModel: 'User',
      userId: entitledViewerContext.user.id,
      full: true,
      role: null,
    });
    const { entity: cappedUserToken } = await createToken({
      ownerModel: 'User',
      userId: entitledViewerContext.user.id,
      full: false,
      role: 'owner',
    });
    const { entity: fullIntegration } = await createIntegration({
      ownerModel: 'OrganizationUser',
      organizationId: organizationA.id,
      userId: entitledViewerOrganizationUser.userId,
      full: true,
      role: null,
    });
    const { entity: fullIntegrationToken } = await createToken({
      ownerModel: 'Integration',
      integrationId: fullIntegration.id,
      full: true,
      role: null,
    });
    const { entity: cappedIntegrationToken } = await createToken({
      ownerModel: 'Integration',
      integrationId: fullIntegration.id,
      full: false,
      role: 'owner',
    });

    const { entity: backedIntegration } = await createIntegration({
      ownerModel: 'OrganizationUser',
      organizationId: organizationA.id,
      userId: organizationOwnerUserA.userId,
      full: false,
      role: null,
      entitlements: [
        {
          sourceModel: 'Project',
          sourceId: privateProject.id,
          resource: 'Project',
          actions: ['read'],
        },
      ],
    });
    const { entity: directEntitledToken } = await createToken({
      ownerModel: 'Integration',
      integrationId: backedIntegration.id,
      full: false,
      role: null,
      entitlements: [
        {
          sourceModel: 'Project',
          sourceId: privateProject.id,
          resource: 'Project',
          actions: ['read'],
        },
      ],
    });
    const { entity: expiredToken } = await createToken({
      ownerModel: 'User',
      userId: ownerContextA.user.id,
      full: true,
      role: null,
      expiresAt: new Date(Date.now() - 60_000),
    });
    const { entity: inactiveToken } = await createToken({
      ownerModel: 'User',
      userId: ownerContextA.user.id,
      full: true,
      role: null,
      isActive: false,
    });
    const { entity: unrelatedToken } = await createToken({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      full: false,
      role: null,
      entitlements: [
        {
          sourceModel: 'Project',
          sourceId: otherProject.id,
          resource: 'Project',
          actions: ['read'],
        },
      ],
    });
    expect([
      spaceA.id,
      viewerOrganizationUserA.id,
      viewerContextA.user.id,
      expiredToken.id,
      inactiveToken.id,
      unrelatedToken.id,
    ]).toBeTruthy();

    // Reverse reflection never bypasses via platform superadmin: an unentitled superadmin is
    // excluded on private records, while a superadmin who holds legitimate access (membership or
    // public visibility) is still admitted.
    const { entity: memberSuperadmin } = await createUser({
      platformRole: PlatformRole.superadmin,
    });
    await createOrganizationUser({
      organizationId: organizationA.id,
      userId: memberSuperadmin.id,
      role: 'owner',
    });

    const record = privateProject as unknown as HydratedRecord;
    const before = await expectFullParity('privateProject read', 'project', record, 'read');
    expect(before.users.map((user) => user.id)).not.toContain(superadmin.id);
    expect(before.users.map((user) => user.id)).toContain(memberSuperadmin.id);
    expect(before.users.map((user) => user.id)).toContain(ownerContextA.user.id);
    expect(before.users.map((user) => user.id)).toContain(entitledViewerContext.user.id);
    expect(before.users.map((user) => user.id)).not.toContain(viewerContextA.user.id);
    expect(before.tokens.map((token) => token.id)).not.toContain(superadminUserToken.id);
    expect(before.tokens.map((token) => token.id)).not.toContain(
      superadminOrganizationUserToken.id,
    );
    expect(before.tokens.map((token) => token.id)).toContain(fullUserToken.id);
    expect(before.tokens.map((token) => token.id)).not.toContain(cappedUserToken.id);
    expect(before.tokens.map((token) => token.id)).toContain(fullIntegrationToken.id);
    expect(before.tokens.map((token) => token.id)).not.toContain(cappedIntegrationToken.id);
    expect(before.tokens.map((token) => token.id)).toContain(directEntitledToken.id);

    const publicResult = await expectFullParity(
      'publicProject read (requirement === true)',
      'project',
      publicProject as unknown as HydratedRecord,
      'read',
    );
    expect(publicResult.users.map((user) => user.id)).toContain(superadmin.id);
    expect(publicResult.tokens.map((token) => token.id)).toContain(superadminUserToken.id);

    // Live revocation: demote organizationOwnerUserA from owner -> viewer
    await db.organizationUser.update({
      where: { id: organizationOwnerUserA.id },
      data: { role: 'viewer' },
    });
    const afterDemote = await expectFullParity(
      'privateProject read after demoting organizationOwnerUserA',
      'project',
      record,
      'read',
    );
    expect(afterDemote.tokens.map((token) => token.id)).not.toContain(directEntitledToken.id);
    expect(afterDemote.users.map((user) => user.id)).not.toContain(ownerContextA.user.id);

    // Soft-delete entitledViewerOrganizationUser and verify even inside db.withDeleted() it stays excluded
    await db.organizationUser.update({
      where: { id: entitledViewerOrganizationUser.id },
      data: { deletedAt: new Date() },
    });
    const insideWithDeleted = await db.withDeleted(() =>
      fetchAdmittedActors('project', record, 'read'),
    );
    expect(insideWithDeleted.users.map((user) => user.id)).not.toContain(
      entitledViewerContext.user.id,
    );
    expect(insideWithDeleted.tokens.map((token) => token.id)).not.toContain(
      fullIntegrationToken.id,
    );
    await expectFullParity(
      'privateProject read after soft-deleting organizationUser',
      'project',
      record,
      'read',
    );

    // Soft-deleting the target record itself inside db.withDeleted() still hydrates the target
    // record in caller scope while keeping soft-deleted actors/memberships excluded.
    const { context: activeAdminContext } = await createOrganizationUser(
      { role: 'admin' },
      { organization: organizationA },
    );
    await db.project.update({
      where: { id: privateProject.id },
      data: { deletedAt: new Date() },
    });
    const onDeletedProject = await db.withDeleted(() =>
      fetchAdmittedActors('project', record, 'read'),
    );
    expect(onDeletedProject.users.map((user) => user.id)).toContain(activeAdminContext.user.id);
    expect(onDeletedProject.users.map((user) => user.id)).not.toContain(
      entitledViewerContext.user.id,
    );
  });

  it('preserves multi-membership all/any, independent backing paths on partial revocation, and intact (sourceId, sourcePath) tuples', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization });
    const { entity: spaceProject } = await createProject({
      ownerModel: 'Space',
      organizationId: organization.id,
      spaceId: space.id,
      readAccess: 'private',
      operateAccess: 'private',
    });

    const { entity: multiUser } = await createUser();
    const { entity: organizationUser } = await createOrganizationUser(
      { role: 'viewer' },
      { organization, user: multiUser },
    );
    const { entity: spaceUser } = await createSpaceUser(
      {
        role: 'viewer',
        entitlements: [
          {
            sourceModel: 'Project',
            sourceId: spaceProject.id,
            resource: 'Project',
            actions: ['read'],
          },
        ],
      },
      { organization, space, organizationUser, user: multiUser },
    );

    const combinedRule: ActionRule = {
      all: [{ rel: 'organization', action: 'read' }, 'read'],
    };
    const combined = await expectFullParity(
      'combined organization read + project read (multi-membership all)',
      'project',
      spaceProject as unknown as HydratedRecord,
      combinedRule,
    );
    expect(combined.users.map((user) => user.id)).toContain(multiUser.id);

    const { entity: dualRoleOwnerUser } = await createUser();
    const { entity: dualOrganizationUser } = await createOrganizationUser(
      { role: 'owner' },
      { organization, user: dualRoleOwnerUser },
    );
    const { entity: dualSpaceUser } = await createSpaceUser(
      { role: 'owner' },
      { organization, space, organizationUser: dualOrganizationUser, user: dualRoleOwnerUser },
    );
    const { entity: dualIntegration } = await createIntegration({
      ownerModel: 'User',
      userId: dualRoleOwnerUser.id,
      full: false,
      role: null,
      entitlements: [
        {
          sourceModel: 'Space',
          sourceId: space.id,
          sourcePath: 'space',
          resource: 'Project',
          actions: ['read'],
        },
      ],
    });
    const { entity: dualToken } = await createToken({
      ownerModel: 'Integration',
      integrationId: dualIntegration.id,
      full: true,
      role: null,
    });
    const { entity: swappedPathToken } = await createToken({
      ownerModel: 'Organization',
      organizationId: organization.id,
      full: false,
      role: null,
      entitlements: [
        {
          sourceModel: 'Organization',
          sourceId: organization.id,
          sourcePath: 'space',
          resource: 'Project',
          actions: ['read'],
        },
      ],
    });

    expect(spaceUser.id).toBeTruthy();
    const beforeDual = await expectFullParity(
      'dual backing paths before revocation',
      'project',
      spaceProject as unknown as HydratedRecord,
      'read',
    );
    expect(beforeDual.tokens.map((token) => token.id)).toContain(dualToken.id);
    expect(beforeDual.tokens.map((token) => token.id)).not.toContain(swappedPathToken.id);

    await db.spaceUser.update({ where: { id: dualSpaceUser.id }, data: { role: 'viewer' } });
    const afterBranch1 = await expectFullParity(
      'dual backing paths after revoking branch 1 only',
      'project',
      spaceProject as unknown as HydratedRecord,
      'read',
    );
    expect(afterBranch1.tokens.map((token) => token.id)).toContain(dualToken.id);

    await db.organizationUser.update({
      where: { id: dualOrganizationUser.id },
      data: { role: 'viewer' },
    });
    const afterBranch2 = await expectFullParity(
      'dual backing paths after revoking both branches',
      'project',
      spaceProject as unknown as HydratedRecord,
      'read',
    );
    expect(afterBranch2.tokens.map((token) => token.id)).not.toContain(dualToken.id);
  });

  it('scales with batches, shared owners, and narrowed entitlement transfer (zero per-holder SQL) across 25 wide-grant holders', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: ownerOrganizationUser } = await createOrganizationUser(
      { role: 'owner' },
      { organization },
    );
    const { entity: project } = await createProject({
      ownerModel: 'Organization',
      organizationId: organization.id,
      readAccess: 'private',
      operateAccess: 'private',
    });

    const unrelatedProjects: Awaited<ReturnType<typeof createProject>>[] = [];
    for (let index = 0; index < 31; index++) {
      unrelatedProjects.push(
        await createProject({
          ownerModel: 'Organization',
          organizationId: organization.id,
          readAccess: 'private',
          operateAccess: 'private',
        }),
      );
    }
    const unrelatedEntitlements = unrelatedProjects.map(({ entity: unrelatedProject }) => ({
      sourceModel: 'Project' as const,
      sourceId: unrelatedProject.id,
      resource: 'Project' as const,
      actions: ['read'],
    }));
    const targetEntitlement = {
      sourceModel: 'Project' as const,
      sourceId: project.id,
      resource: 'Project' as const,
      actions: ['read'],
    };

    const { entity: wideEntitledViewer, context: wideViewerContext } = await createOrganizationUser(
      {
        role: 'viewer',
        entitlements: [...unrelatedEntitlements, targetEntitlement],
      },
      { organization },
    );
    expect(wideEntitledViewer.id).toBeTruthy();

    const { entity: sharedIntegration } = await createIntegration({
      ownerModel: 'OrganizationUser',
      organizationId: organization.id,
      userId: ownerOrganizationUser.userId,
      full: false,
      role: null,
      entitlements: [...unrelatedEntitlements, targetEntitlement],
    });

    const holderCount = 25;
    const holderTokens: string[] = [];
    for (let index = 0; index < holderCount; index++) {
      const { entity: token } = await createToken({
        ownerModel: 'Integration',
        integrationId: sharedIntegration.id,
        full: false,
        role: null,
        entitlements: [...unrelatedEntitlements, targetEntitlement],
      });
      holderTokens.push(token.id);
    }

    let queryCount = 0;
    let transferredTokenEntitlementRowCount = 0;
    let transferredMemberEntitlementRowCount = 0;
    const delegates = [
      'user',
      'token',
      'integration',
      'organizationUser',
      'spaceUser',
      'entitlement',
      'project',
      'organization',
      'space',
    ] as const;
    const originals: Array<() => void> = [];
    for (const name of delegates) {
      const target = db[name] as unknown as Record<string, (...args: unknown[]) => unknown>;
      for (const method of ['findMany', 'findFirst', 'findUnique'] as const) {
        const original = target[method];
        if (typeof original !== 'function') continue;
        target[method] = (...args: unknown[]) => {
          queryCount++;
          const pending = original.apply(target, args);
          if (
            method === 'findMany' &&
            (name === 'token' || name === 'organizationUser' || name === 'spaceUser')
          ) {
            return Promise.resolve(pending).then((rows) => {
              if (Array.isArray(rows)) {
                for (const row of rows as { targetEntitlements?: unknown[] }[]) {
                  const count = row.targetEntitlements?.length ?? 0;
                  if (name === 'token') transferredTokenEntitlementRowCount += count;
                  else transferredMemberEntitlementRowCount += count;
                }
              }
              return rows;
            });
          }
          return pending;
        };
        originals.push(() => {
          target[method] = original;
        });
      }
    }
    let result: Awaited<ReturnType<typeof fetchAdmittedActors>>;
    try {
      result = await fetchAdmittedActors('project', project as unknown as HydratedRecord, 'read');
    } finally {
      for (const restore of originals) restore();
    }

    expect(result.tokens.map((token) => token.id).sort()).toEqual(holderTokens.sort());
    expect(result.users.map((user) => user.id).sort()).toEqual(
      [ownerOrganizationUser.userId, wideViewerContext.user.id].sort(),
    );
    expect(queryCount).toBeLessThanOrEqual(14);
    // 25 tokens × 32 stored entitlements -> only 25 matching rows transferred (NOT 800!)
    expect(transferredTokenEntitlementRowCount).toBe(holderCount);
    // wideEntitledViewer × 32 stored entitlements -> only 1 matching project row (+ at most 1 organization self-grant on owner), NOT 32+!
    expect(transferredMemberEntitlementRowCount).toBeLessThanOrEqual(2);
    // Returned tokens are plain Token rows without entitlements — never presenting narrowed targetEntitlements as complete TokenWithRelations.
    expect(result.tokens[0]).toBeDefined();
    expect('targetEntitlements' in (result.tokens[0] as Record<string, unknown>)).toBe(false);
    expect('integration' in (result.tokens[0] as Record<string, unknown>)).toBe(false);

    // Verify shared upstream Integration stays complete in hydrateMany/Redis (32 entitlements) and memoizes to one Permissions reference.
    const hydratedPair = (await hydrateMany(
      'token',
      result.tokens.slice(0, 2) as unknown as HydratedRecord[],
    )) as unknown as TokenWithRelations[];
    expect(hydratedPair[0]?.integration?.targetEntitlements.length).toBe(32);
    const cache = new Map<string, ReturnType<typeof permissionsOfDelegateOwner>>();
    const [firstToken, secondToken] = hydratedPair;
    expect(firstToken && secondToken).toBeTruthy();
    if (firstToken && secondToken) {
      const firstOwner = permissionsOfDelegateOwner(firstToken, () => [], cache);
      const secondOwner = permissionsOfDelegateOwner(secondToken, () => [], cache);
      expect(firstOwner).toBe(secondOwner);
      expect(cache.size).toBe(2); // Integration + OrganizationUser
    }
  }, 30_000);

  it('handles row permissionRules, tenantPermissionRules, actingAsTheRecordsIntegration, and actor:Acting comparisons in parity with check()', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: targetUser } = await createUser({ email: 'target-rule@example.com' });
    const { entity: otherUser } = await createUser({ email: 'other-rule@example.com' });

    await db.organization.update({
      where: { id: organization.id },
      data: {
        tenantPermissionRules: {
          'db:Contact': {
            read: { rule: { field: 'label', operator: 'equals', value: 'open' } },
          },
        },
      },
    });
    const { entity: openContact } = await createContact({
      ownerModel: 'Organization',
      organizationId: organization.id,
      type: 'website',
      label: 'open',
      value: { url: 'https://open.example.com' },
    });
    const { entity: userTargetedContact } = await createContact({
      ownerModel: 'Organization',
      organizationId: organization.id,
      type: 'website',
      label: 'targeted',
      value: { url: 'https://targeted.example.com' },
      permissionRules: {
        read: {
          rule: { field: 'actor:User.email', operator: 'equals', value: targetUser.email },
        },
      },
    });

    const openResult = await expectFullParity(
      'open Contact via tenantPermissionRules',
      'contact',
      openContact as unknown as HydratedRecord,
      'read',
    );
    expect(openResult.users.map((user) => user.id)).toContain(otherUser.id);

    const targetedResult = await expectFullParity(
      'targeted Contact via actor:User.email row permissionRule',
      'contact',
      userTargetedContact as unknown as HydratedRecord,
      'read',
    );
    expect(targetedResult.users.map((user) => user.id)).toContain(targetUser.id);
    expect(targetedResult.users.map((user) => user.id)).not.toContain(otherUser.id);

    const { entity: integrationA } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: organization.id,
      full: false,
      role: null,
    });
    const { entity: integrationB } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: organization.id,
      full: false,
      role: null,
    });
    const { entity: resourceA } = await createIntegrationResource({
      integrationId: integrationA.id,
    });
    const { entity: matchingToken } = await createToken({
      ownerModel: 'Integration',
      integrationId: integrationA.id,
      name: 'Token',
      full: false,
      role: null,
    });
    const { entity: otherIntegrationToken } = await createToken({
      ownerModel: 'Integration',
      integrationId: integrationB.id,
      name: 'Other',
      full: false,
      role: null,
    });

    // Even if caller passes stale actor:Acting in bridgeData, Pass 1 and Pass 2 stay aligned.
    const integrationRuleResult = await expectFullParity(
      'IntegrationResource actingAsTheRecordsIntegration',
      'integrationResource',
      resourceA as unknown as HydratedRecord,
      actingAsTheRecordsIntegration,
      { bridgeData: { 'actor:Acting': [{ model: ActorModel.User }] } },
    );
    expect(integrationRuleResult.tokens.map((token) => token.id)).toContain(matchingToken.id);
    expect(integrationRuleResult.tokens.map((token) => token.id)).not.toContain(
      otherIntegrationToken.id,
    );

    // Value-side actor:Acting.model comparison & flipped field-side actor:Acting.model comparison
    const valueSideActingRule: ActionRule = {
      rule: {
        all: [
          { field: 'actor:Token.name', operator: 'exists' },
          { field: 'actor:Token.name', operator: 'equals', path: 'actor:Acting.model' },
        ],
      },
    };
    const valueSideResult = await expectFullParity(
      'value-side actor:Acting.model comparison',
      'integrationResource',
      resourceA as unknown as HydratedRecord,
      valueSideActingRule,
    );
    expect(valueSideResult.tokens.map((token) => token.id)).toContain(matchingToken.id);
    expect(valueSideResult.tokens.map((token) => token.id)).not.toContain(otherIntegrationToken.id);

    const flippedActingRule: ActionRule = {
      rule: {
        all: [
          { field: 'actor:Acting.model', operator: 'exists' },
          { field: 'actor:Token.name', operator: 'exists' },
          { field: 'actor:Acting.model', operator: 'equals', path: 'actor:Token.name' },
        ],
      },
    };
    const flippedResult = await expectFullParity(
      'flipped field-side actor:Acting.model comparison',
      'integrationResource',
      resourceA as unknown as HydratedRecord,
      flippedActingRule,
    );
    expect(flippedResult.tokens.map((token) => token.id)).toContain(matchingToken.id);
    expect(flippedResult.tokens.map((token) => token.id)).not.toContain(otherIntegrationToken.id);

    // Pseudo-records with null id (Organization:create and unsaved Space) match check() without throwing.
    await expectFullParity(
      'organization create pseudo-record (grant.id === null)',
      'organization',
      {} as HydratedRecord,
      'create',
    );
    await expectFullParity(
      'unsaved space pseudo-record (grant.id === null)',
      'space',
      { organizationId: organization.id } as unknown as HydratedRecord,
      'read',
    );

    // Valid positive actor rules without a Prisma form (matches, dayIn) over-approximate cleanly in Pass 1 and confirm in Pass 2.
    const regexRule: ActionRule = {
      rule: {
        all: [
          { field: 'actor:User.email', operator: Operator.exists },
          { field: 'actor:User.email', operator: Operator.matches, value: '^target-rule@' },
        ],
      },
    };
    const regexResult = await expectFullParity(
      'actor:User.email matches rule without Prisma form',
      'contact',
      userTargetedContact as unknown as HydratedRecord,
      regexRule,
    );
    expect(regexResult.users.map((user) => user.id)).toContain(targetUser.id);
    expect(regexResult.users.map((user) => user.id)).not.toContain(otherUser.id);

    const dayInRule: ActionRule = {
      rule: {
        all: [
          { field: 'actor:User.createdAt', operator: Operator.exists },
          {
            field: 'actor:User.createdAt',
            dateOperator: DateOperator.dayIn,
            value: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
          },
        ],
      },
    };
    await expectFullParity(
      'actor:User.createdAt dayIn rule without Prisma form',
      'contact',
      userTargetedContact as unknown as HydratedRecord,
      dayInRule,
    );

    const enumContainsRule: ActionRule = {
      rule: {
        all: [
          { field: 'actor:User.platformRole', operator: Operator.exists },
          { field: 'actor:User.platformRole', operator: Operator.contains, value: 'admin' },
        ],
      },
    };
    await expectFullParity(
      'actor:User.platformRole enum contains rule without Prisma form',
      'contact',
      userTargetedContact as unknown as HydratedRecord,
      enumContainsRule,
    );
  });
});
