import { afterEach, describe, expect, it } from 'bun:test';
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
import { createPermissions } from '@template/permissions/client';
import { type ActionRule, check } from '@template/permissions/rebac';
import { actingAsTheRecordsIntegration } from '@template/permissions/rebac/rebacSchemaRules';
import { ownerIsPresent } from '#/lib/context/fetchTokenContext';
import type { TokenWithRelations } from '#/lib/context/types';
import { fetchAdmittedActors } from '#/lib/permissions/admittedActors/fetchAdmittedActors';
import { installPermissionsFor } from '#/lib/permissions/userPermissions';

/**
 * Exhaustive ground-truth evaluator: installs every active User and every active Token (whose
 * owner is present) via `installPermissionsFor` and evaluates `check()` on the hydrated record.
 */
const groundTruthAdmittedActors = async (
  model: AccessorName,
  record: HydratedRecord,
  actionOrRule: ActionRule,
  options?: {
    bridgeData?: Record<string, Record<string, unknown>[]>;
    includeSuperadmins?: boolean;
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
    const includeSuperadmins = options?.includeSuperadmins ?? true;

    const allUsers = await db.user.findMany();
    const allOrgUsers = (await db.organizationUser.findMany({
      where: { organization: {} },
      include: includeTargetEntitlements('OrganizationUser'),
    })) as OrganizationUserWithEntitlements[];
    const allSpaceUsers = (await db.spaceUser.findMany({
      where: { space: { organization: {} } },
      include: includeTargetEntitlements('SpaceUser'),
    })) as SpaceUserWithEntitlements[];

    const userIds: string[] = [];
    for (const user of allUsers) {
      if (!includeSuperadmins && user.platformRole === PlatformRole.superadmin) continue;
      const permix = createPermissions();
      await installPermissionsFor(permix, {
        user,
        token: null,
        organizationUsers: allOrgUsers.filter((m) => m.userId === user.id),
        spaceUsers: allSpaceUsers.filter((m) => m.userId === user.id),
      });
      if (check(permix, model, hydratedRecord, actionOrRule, fixedBridgeData)) {
        userIds.push(user.id);
      }
    }

    const rawTokens = (await db.token.findMany({
      where: { isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      include: includeTargetEntitlements('Token'),
    })) as WithTargetEntitlements<Token>[];
    const hydratedTokens = await hydrateMany('token', rawTokens);
    const userById = new Map<string, User>(allUsers.map((u) => [u.id, u]));

    const tokenIds: string[] = [];
    for (const token of hydratedTokens) {
      if (!ownerIsPresent(token as unknown as HydratedRecord & Token)) continue;
      const typedToken = token as unknown as TokenWithRelations;
      const tokenUser =
        typedToken.ownerModel === 'User' && typedToken.userId
          ? (userById.get(typedToken.userId) ?? null)
          : null;
      if (!includeSuperadmins && tokenUser?.platformRole === PlatformRole.superadmin) continue;
      const permix = createPermissions();
      await installPermissionsFor(permix, {
        user: tokenUser,
        token: typedToken,
        organizationUsers: tokenUser ? allOrgUsers.filter((m) => m.userId === tokenUser.id) : [],
        spaceUsers: tokenUser ? allSpaceUsers.filter((m) => m.userId === tokenUser.id) : [],
      });
      if (check(permix, model, hydratedRecord, actionOrRule, fixedBridgeData)) {
        tokenIds.push(typedToken.id);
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
    includeSuperadmins?: boolean;
  },
) => {
  const now = new Date();
  const bridgeData = { 'actor:Clock': [{ now }], ...options?.bridgeData };
  const [actual, expected] = await Promise.all([
    fetchAdmittedActors(model, record, actionOrRule, {
      bridgeData,
      includeSuperadmins: options?.includeSuperadmins,
    }),
    groundTruthAdmittedActors(model, record, actionOrRule, {
      bridgeData,
      includeSuperadmins: options?.includeSuperadmins,
    }),
  ]);
  expect(
    actual.users.map((u) => u.id),
    `${label} users`,
  ).toEqual(expected.userIds);
  expect(
    actual.tokens.map((t) => t.id),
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
    const { entity: superadminOrgSeat } = await createOrganizationUser(
      { role: 'viewer' },
      { organization: organizationB, user: superadmin },
    );
    // An OrganizationUser-owned token of a superadmin does NOT get superadmin bypass.
    const { entity: superadminOrgSeatToken } = await createToken({
      ownerModel: 'OrganizationUser',
      organizationId: organizationB.id,
      userId: superadmin.id,
      role: 'viewer',
      full: false,
    });
    expect(superadminOrgSeat.id).toBeTruthy();

    const { entity: ownerSeatA, context: ownerCtxA } = await createOrganizationUser(
      { role: 'owner' },
      { organization: organizationA },
    );
    const { entity: viewerSeatA, context: viewerCtxA } = await createOrganizationUser(
      { role: 'viewer' },
      { organization: organizationA },
    );
    const { entity: strangerOrgSeatB } = await createOrganizationUser(
      { role: 'owner' },
      { organization: organizationB },
    );
    expect(strangerOrgSeatB.id).toBeTruthy();

    // Private org project: owner reads via role; viewer does NOT read unless entitled.
    const { entity: privateProject } = await createProject({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      readAccess: 'private',
      operateAccess: 'private',
    });
    const { entity: otherProject } = await createProject({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      readAccess: 'private',
      operateAccess: 'private',
    });

    // Entitled viewer member on privateProject via OrganizationUser entitlement
    const { entity: entitledViewerSeat, context: entitledViewerCtx } = await createOrganizationUser(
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
    // Full delegate token on entitledViewer User -> INHERITS entitlement without its own entitlement row
    const { entity: fullUserToken } = await createToken({
      ownerModel: 'User',
      userId: entitledViewerCtx.user.id,
      full: true,
      role: null,
    });
    // Capped delegate token on entitledViewer User -> does NOT inherit entitlement
    const { entity: cappedUserToken } = await createToken({
      ownerModel: 'User',
      userId: entitledViewerCtx.user.id,
      full: false,
      role: 'owner',
    });
    // Full Integration -> Full Token chain on entitledViewer OrganizationUser -> INHERITS entitlement
    const { entity: fullIntegration } = await createIntegration({
      ownerModel: 'OrganizationUser',
      organizationId: organizationA.id,
      userId: entitledViewerSeat.userId,
      full: true,
      role: null,
    });
    const { entity: fullIntegrationToken } = await createToken({
      ownerModel: 'Integration',
      integrationId: fullIntegration.id,
      full: true,
      role: null,
    });
    // Capped token on fullIntegration -> drops inherited entitlements
    const { entity: cappedIntegrationToken } = await createToken({
      ownerModel: 'Integration',
      integrationId: fullIntegration.id,
      full: false,
      role: 'owner',
    });

    // Integration backed by ownerSeatA (owner role) holding an entitlement on privateProject,
    // delegated to a non-full Token holding its OWN entitlement on privateProject
    const { entity: backedIntegration } = await createIntegration({
      ownerModel: 'OrganizationUser',
      organizationId: organizationA.id,
      userId: ownerSeatA.userId,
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
    // Expired and inactive tokens must never be admitted
    const { entity: expiredToken } = await createToken({
      ownerModel: 'User',
      userId: ownerCtxA.user.id,
      full: true,
      role: null,
      expiresAt: new Date(Date.now() - 60_000),
    });
    const { entity: inactiveToken } = await createToken({
      ownerModel: 'User',
      userId: ownerCtxA.user.id,
      full: true,
      role: null,
      isActive: false,
    });
    // Unrelated entitlement on otherProject (must not leak onto privateProject)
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
      viewerSeatA.id,
      viewerCtxA.user.id,
      expiredToken.id,
      inactiveToken.id,
      unrelatedToken.id,
    ]).toBeTruthy();

    const record = privateProject as unknown as HydratedRecord;
    const before = await expectFullParity(
      'privateProject read (with superadmins)',
      'project',
      record,
      'read',
    );
    expect(before.users.map((u) => u.id)).toContain(superadmin.id);
    expect(before.users.map((u) => u.id)).toContain(ownerCtxA.user.id);
    expect(before.users.map((u) => u.id)).toContain(entitledViewerCtx.user.id);
    expect(before.users.map((u) => u.id)).not.toContain(viewerCtxA.user.id);
    expect(before.tokens.map((t) => t.id)).toContain(superadminUserToken.id);
    expect(before.tokens.map((t) => t.id)).not.toContain(superadminOrgSeatToken.id);
    expect(before.tokens.map((t) => t.id)).toContain(fullUserToken.id);
    expect(before.tokens.map((t) => t.id)).not.toContain(cappedUserToken.id);
    expect(before.tokens.map((t) => t.id)).toContain(fullIntegrationToken.id);
    expect(before.tokens.map((t) => t.id)).not.toContain(cappedIntegrationToken.id);
    expect(before.tokens.map((t) => t.id)).toContain(directEntitledToken.id);

    // Superadmin exclusion
    const noSuper = await expectFullParity(
      'privateProject read (no superadmins)',
      'project',
      record,
      'read',
      { includeSuperadmins: false },
    );
    expect(noSuper.users.map((u) => u.id)).not.toContain(superadmin.id);
    expect(noSuper.tokens.map((t) => t.id)).not.toContain(superadminUserToken.id);

    // Live revocation: demote ownerSeatA from owner -> viewer (breaks backedIntegration -> directEntitledToken)
    await db.organizationUser.update({
      where: { id: ownerSeatA.id },
      data: { role: 'viewer' },
    });
    const afterDemote = await expectFullParity(
      'privateProject read after demoting backing owner',
      'project',
      record,
      'read',
    );
    expect(afterDemote.tokens.map((t) => t.id)).not.toContain(directEntitledToken.id);
    expect(afterDemote.users.map((u) => u.id)).not.toContain(ownerCtxA.user.id);

    // Soft-delete entitledViewerSeat and verify even inside db.withDeleted() it stays excluded
    await db.organizationUser.update({
      where: { id: entitledViewerSeat.id },
      data: { deletedAt: new Date() },
    });
    const insideWithDeleted = await db.withDeleted(() =>
      fetchAdmittedActors('project', record, 'read'),
    );
    expect(insideWithDeleted.users.map((u) => u.id)).not.toContain(entitledViewerCtx.user.id);
    expect(insideWithDeleted.tokens.map((t) => t.id)).not.toContain(fullIntegrationToken.id);
    await expectFullParity(
      'privateProject read after soft-deleting seat',
      'project',
      record,
      'read',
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

    // User with TWO memberships: OrganizationUser(viewer) + SpaceUser(entitled on spaceProject)
    const { entity: multiUser } = await createUser();
    const { entity: orgSeat } = await createOrganizationUser(
      { role: 'viewer' },
      { organization, user: multiUser },
    );
    const { entity: spaceSeat } = await createSpaceUser(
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
      { organization, space, organizationUser: orgSeat, user: multiUser },
    );

    // Rule combining an Organization grant AND a Project read (requires BOTH memberships together!)
    const combinedRule: ActionRule = {
      all: [{ rel: 'organization', action: 'read' }, 'read'],
    };
    const combined = await expectFullParity(
      'combined org read + project read (multi-membership all)',
      'project',
      spaceProject as unknown as HydratedRecord,
      combinedRule,
    );
    expect(combined.users.map((u) => u.id)).toContain(multiUser.id);

    // Two independent backing paths for a User-owned Integration -> Token:
    // User holds BOTH SpaceUser(owner) AND OrganizationUser(owner).
    const { entity: dualOwner } = await createUser();
    const { entity: dualOrgSeat } = await createOrganizationUser(
      { role: 'owner' },
      { organization, user: dualOwner },
    );
    const { entity: dualSpaceSeat } = await createSpaceUser(
      { role: 'owner' },
      { organization, space, organizationUser: dualOrgSeat, user: dualOwner },
    );
    const { entity: dualIntegration } = await createIntegration({
      ownerModel: 'User',
      userId: dualOwner.id,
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
    // Swapped (sourceId, sourcePath) mismatch trap: anchor at organization.id with wrong sourcePath 'space'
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

    expect(spaceSeat.id).toBeTruthy();
    const beforeDual = await expectFullParity(
      'dual backing paths before revocation',
      'project',
      spaceProject as unknown as HydratedRecord,
      'read',
    );
    expect(beforeDual.tokens.map((t) => t.id)).toContain(dualToken.id);
    expect(beforeDual.tokens.map((t) => t.id)).not.toContain(swappedPathToken.id);

    // Revoke branch 1 (demote SpaceUser): OrganizationUser(owner) still backs spaceProject!
    await db.spaceUser.update({ where: { id: dualSpaceSeat.id }, data: { role: 'viewer' } });
    const afterBranch1 = await expectFullParity(
      'dual backing paths after revoking branch 1 only',
      'project',
      spaceProject as unknown as HydratedRecord,
      'read',
    );
    expect(afterBranch1.tokens.map((t) => t.id)).toContain(dualToken.id);

    // Revoke branch 2 (demote OrganizationUser): now dualToken loses access!
    await db.organizationUser.update({ where: { id: dualOrgSeat.id }, data: { role: 'viewer' } });
    const afterBranch2 = await expectFullParity(
      'dual backing paths after revoking both branches',
      'project',
      spaceProject as unknown as HydratedRecord,
      'read',
    );
    expect(afterBranch2.tokens.map((t) => t.id)).not.toContain(dualToken.id);
  });

  it('scales with batches and shared owners (zero per-holder SQL) across 25 holders sharing one upstream Integration', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: ownerSeat } = await createOrganizationUser({ role: 'owner' }, { organization });
    const { entity: project } = await createProject({
      ownerModel: 'Organization',
      organizationId: organization.id,
      readAccess: 'private',
      operateAccess: 'private',
    });
    const { entity: sharedIntegration } = await createIntegration({
      ownerModel: 'OrganizationUser',
      organizationId: organization.id,
      userId: ownerSeat.userId,
      full: false,
      role: null,
      entitlements: [
        {
          sourceModel: 'Project',
          sourceId: project.id,
          resource: 'Project',
          actions: ['read'],
        },
      ],
    });

    const holderCount = 25;
    const holderTokens: string[] = [];
    for (let i = 0; i < holderCount; i++) {
      const { entity: token } = await createToken({
        ownerModel: 'Integration',
        integrationId: sharedIntegration.id,
        full: false,
        role: null,
        entitlements: [
          {
            sourceModel: 'Project',
            sourceId: project.id,
            resource: 'Project',
            actions: ['read'],
          },
        ],
      });
      holderTokens.push(token.id);
    }

    // Count Prisma findMany / findFirst / findUnique operations during fetchAdmittedActors
    let queryCount = 0;
    const origDelegate = db.delegate.bind(db);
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
          return original.apply(target, args);
        };
        originals.push(() => {
          target[method] = original;
        });
      }
    }
    const restore = () => {
      for (const fn of originals) fn();
    };
    void origDelegate;

    let result: Awaited<ReturnType<typeof fetchAdmittedActors>>;
    try {
      result = await fetchAdmittedActors('project', project as unknown as HydratedRecord, 'read', {
        actorKinds: ['Token'],
        includeSuperadmins: false,
      });
    } finally {
      restore();
    }

    expect(result.tokens.map((t) => t.id).sort()).toEqual(holderTokens.sort());
    // Must NOT scale with the 25 holders: bounded by a small constant number of batched queries!
    expect(queryCount).toBeLessThanOrEqual(12);
    // All 25 tokens share ONE sharedIntegration -> ONE OrganizationUser owner (<= 3 unique owners built, NOT 25!)
    expect(result.metrics.uniqueOwnersBuilt).toBeLessThanOrEqual(3);
  });

  it('handles row permissionRules, tenantPermissionRules, and actingAsTheRecordsIntegration rules in parity with check()', async () => {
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
    expect(openResult.users.map((u) => u.id)).toContain(otherUser.id);

    const targetedResult = await expectFullParity(
      'targeted Contact via actor:User.email row permissionRule',
      'contact',
      userTargetedContact as unknown as HydratedRecord,
      'read',
    );
    expect(targetedResult.users.map((u) => u.id)).toContain(targetUser.id);
    expect(targetedResult.users.map((u) => u.id)).not.toContain(otherUser.id);

    // actingAsTheRecordsIntegration: pure { rule } admitting an Integration-owned Token with no grant/entitlement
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
      full: false,
      role: null,
    });
    const { entity: otherIntegrationToken } = await createToken({
      ownerModel: 'Integration',
      integrationId: integrationB.id,
      full: false,
      role: null,
    });

    const integrationRuleResult = await expectFullParity(
      'IntegrationResource actingAsTheRecordsIntegration',
      'integrationResource',
      resourceA as unknown as HydratedRecord,
      actingAsTheRecordsIntegration,
    );
    expect(integrationRuleResult.tokens.map((t) => t.id)).toContain(matchingToken.id);
    expect(integrationRuleResult.tokens.map((t) => t.id)).not.toContain(otherIntegrationToken.id);
  });
});
