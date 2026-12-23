import { afterEach, describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import { type AccessorName, db, type HydratedRecord, hydrateMany, Prisma } from '@template/db';
import {
  cleanupTouchedTables,
  createArtifact,
  createArtifactPermission,
  createArtifactPlacement,
  createContact,
  createCustomerRelationship,
  createIntegration,
  createOrganization,
  createOrganizationUser,
  createProject,
  createProjectIntegration,
  createSpace,
  createSpaceUser,
  createToken,
  createUser,
} from '@template/db/test';
import { createPermissions, type Permix } from '@template/permissions/client';
import { type ActionRule, check } from '@template/permissions/rebac';
import { StoredPermissionRuleRefusedError } from '@template/permissions/rebac/storedPermissionRuleRefusedError';
import type { Context } from 'hono';
import { installPermissionsFor } from '#/lib/permissions/userPermissions';
import { fetchAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import { fetchOwnerRootArtifactOrThrow } from '#/modules/artifact/services/artifactOwner';
import type { AppEnv } from '#/types/appEnv';
import { entitlementInputFor } from '#tests/utils/entitlementInputFor';

const fakeContext = (permix: Permix): Context<AppEnv> =>
  ({
    get: (key: string) => {
      if (key === 'permix') return permix;
      if (key === 'db') return db;
      return undefined;
    },
  }) as unknown as Context<AppEnv>;

const createInstalledPermix = async (setup: {
  user: Parameters<typeof installPermissionsFor>[1]['user'];
  token: Parameters<typeof installPermissionsFor>[1]['token'];
  organizationUsers: Record<string, unknown>[];
  spaceUsers: Record<string, unknown>[];
}): Promise<Permix> => {
  const permix = createPermissions();
  await installPermissionsFor(permix, {
    ...setup,
    organizationUsers: setup.organizationUsers.map((seat) => ({
      targetEntitlements: [],
      ...seat,
    })) as unknown as Parameters<typeof installPermissionsFor>[1]['organizationUsers'],
    spaceUsers: setup.spaceUsers.map((seat) => ({
      targetEntitlements: [],
      ...seat,
    })) as unknown as Parameters<typeof installPermissionsFor>[1]['spaceUsers'],
  });
  return permix;
};

const assertDifferentialEquivalence = async (
  label: string,
  permix: Permix,
  model: AccessorName,
  actionOrRule: ActionRule = 'read',
) => {
  const allRows = (await db.delegate(model).findMany()) as HydratedRecord[];
  const hydrated = await hydrateMany(model, allRows);
  const expectedIds = hydrated
    .filter((row) => check(permix, model, row, actionOrRule))
    .map((row) => String(row.id))
    .sort();

  const where = await fetchAdmittedRecordsWhere(fakeContext(permix), model, actionOrRule);
  const reflectedRows = (await db.delegate(model).findMany({ where })) as { id: string }[];
  const reflectedIds = reflectedRows.map((row) => row.id).sort();

  expect(reflectedIds, `${label} (${model})`).toEqual(expectedIds);
};

describe('fetchAdmittedRecordsWhere differential equivalence against check()', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('matches hydrateMany + check() across Project, Artifact, ArtifactPlacement, ProjectIntegration, and Contact for every actor shape', async () => {
    const { entity: organizationA } = await createOrganization();
    const { entity: organizationB } = await createOrganization();
    const { entity: spaceA } = await createSpace({}, { organization: organizationA });
    const { entity: spaceB } = await createSpace({}, { organization: organizationB });

    const ownerSeatA = await createOrganizationUser(
      { role: 'owner' },
      { organization: organizationA },
    );
    const adminSeatA = await createOrganizationUser(
      { role: 'admin' },
      { organization: organizationA },
    );
    const memberSeatA = await createOrganizationUser(
      { role: 'member' },
      { organization: organizationA },
    );
    const viewerSeatA = await createOrganizationUser(
      { role: 'viewer' },
      { organization: organizationA },
    );
    const spaceMemberSeatA = await createSpaceUser(
      { role: 'member' },
      {
        organization: organizationA,
        space: spaceA,
        organizationUser: memberSeatA.entity,
        user: memberSeatA.context.user,
      },
    );
    const organizationBMemberSeat = await createOrganizationUser(
      { role: 'member' },
      { organization: organizationB },
    );
    const organizationBViewerSeat = await createOrganizationUser(
      { role: 'viewer' },
      { organization: organizationB },
    );
    const { entity: outsider } = await createUser();
    const { entity: superadmin } = await createUser({ platformRole: 'superadmin' });

    const { entity: customerRelationship } = await createCustomerRelationship({
      providerModel: 'Organization',
      providerOrganizationId: organizationA.id,
      customerModel: 'Organization',
      customerOrganizationId: organizationB.id,
    });

    // Projects across all five owner models and access combinations
    const { entity: organizationPrivateProject } = await createProject({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      readAccess: 'private',
      operateAccess: 'private',
    });
    await createProject({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      readAccess: 'tenant',
      operateAccess: 'private',
    });
    await createProject({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      readAccess: 'private',
      operateAccess: 'tenant',
    });
    await createProject({
      ownerModel: 'Space',
      organizationId: organizationA.id,
      spaceId: spaceA.id,
      readAccess: 'tenant',
      operateAccess: 'private',
    });
    await createProject({
      ownerModel: 'Space',
      organizationId: organizationB.id,
      spaceId: spaceB.id,
      readAccess: 'public',
      operateAccess: 'private',
    });
    await createProject({
      ownerModel: 'OrganizationUser',
      organizationId: organizationA.id,
      userId: memberSeatA.context.user.id,
      readAccess: 'private',
      operateAccess: 'private',
    });
    await createProject({
      ownerModel: 'SpaceUser',
      organizationId: organizationA.id,
      spaceId: spaceA.id,
      userId: memberSeatA.context.user.id,
      readAccess: 'tenant',
      operateAccess: 'private',
    });
    await createProject({
      ownerModel: 'User',
      userId: outsider.id,
      readAccess: 'private',
      operateAccess: 'private',
    });

    // ProjectIntegrations
    const { entity: integrationA } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
    });
    await createProjectIntegration({
      projectId: organizationPrivateProject.id,
      integrationId: integrationA.id,
    });

    // Artifacts + Placements + Active/Expired/Cross-tenant/CustomerRelationship ArtifactPermissions
    const organizationARoot = await fetchOwnerRootArtifactOrThrow({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
    });
    const spaceARoot = await fetchOwnerRootArtifactOrThrow({
      ownerModel: 'Space',
      organizationId: organizationA.id,
      spaceId: spaceA.id,
    });
    const memberARoot = await fetchOwnerRootArtifactOrThrow({
      ownerModel: 'OrganizationUser',
      organizationId: organizationA.id,
      userId: memberSeatA.context.user.id,
    });

    const { entity: organizationPrivateFolder } = await createArtifact({
      kind: 'folder',
      ownerModel: 'Organization',
      organizationId: organizationA.id,
    });
    await createArtifactPlacement({
      artifactId: organizationPrivateFolder.id,
      containerArtifactId: organizationARoot.id,
      readAccess: 'private',
    });

    const { entity: organizationPublicFolder } = await createArtifact({
      kind: 'folder',
      ownerModel: 'Organization',
      organizationId: organizationA.id,
    });
    await createArtifactPlacement({
      artifactId: organizationPublicFolder.id,
      containerArtifactId: organizationARoot.id,
      readAccess: 'public',
    });

    const { entity: organizationTenantOperateFolder } = await createArtifact({
      kind: 'folder',
      ownerModel: 'Organization',
      organizationId: organizationA.id,
    });
    await createArtifactPlacement({
      artifactId: organizationTenantOperateFolder.id,
      containerArtifactId: organizationARoot.id,
      readAccess: 'private',
      operateAccess: 'tenant',
    });

    const { entity: spaceTenantFile } = await createArtifact({
      kind: 'file',
      ownerModel: 'Space',
      organizationId: organizationA.id,
      spaceId: spaceA.id,
    });
    await createArtifactPlacement({
      artifactId: spaceTenantFile.id,
      containerArtifactId: spaceARoot.id,
      readAccess: 'tenant',
    });

    const { entity: memberPrivateFile } = await createArtifact({
      kind: 'file',
      ownerModel: 'OrganizationUser',
      organizationId: organizationA.id,
      userId: memberSeatA.context.user.id,
    });
    await createArtifactPlacement({
      artifactId: memberPrivateFile.id,
      containerArtifactId: memberARoot.id,
      readAccess: 'private',
    });

    const { entity: customerSharedFile } = await createArtifact({
      kind: 'file',
      ownerModel: 'Organization',
      organizationId: organizationA.id,
    });
    await createArtifactPlacement({
      artifactId: customerSharedFile.id,
      containerArtifactId: organizationPrivateFolder.id,
      readAccess: 'inherit',
    });
    await createArtifactPermission({
      artifactId: customerSharedFile.id,
      granteeModel: 'CustomerRelationship',
      granteeCustomerRelationshipId: customerRelationship.id,
      role: 'viewer',
    });

    // The other way over the same relationship: the customer's artifact reaches the provider
    const { entity: sharedByCustomer } = await createArtifact({
      kind: 'file',
      ownerModel: 'Organization',
      organizationId: organizationB.id,
    });
    await createArtifactPermission({
      artifactId: sharedByCustomer.id,
      granteeModel: 'CustomerRelationship',
      granteeCustomerRelationshipId: customerRelationship.id,
      role: 'viewer',
    });

    // Cross-tenant Space grant: organizationA artifact shared with spaceB (under organizationB,
    // which opens db:Space:read to its own organization readers).
    const { entity: crossTenantSpaceSharedFile } = await createArtifact({
      kind: 'file',
      ownerModel: 'Organization',
      organizationId: organizationA.id,
    });
    await createArtifactPlacement({
      artifactId: crossTenantSpaceSharedFile.id,
      containerArtifactId: organizationPrivateFolder.id,
      readAccess: 'private',
    });
    await createArtifactPermission({
      artifactId: crossTenantSpaceSharedFile.id,
      granteeModel: 'Space',
      granteeSpaceId: spaceB.id,
      role: 'viewer',
    });

    // Expired grant to outsider must NOT admit
    await createArtifactPermission({
      artifactId: organizationPrivateFolder.id,
      granteeModel: 'User',
      granteeUserId: outsider.id,
      role: 'viewer',
      expiresAt: new Date(Date.now() - 60_000),
    });

    // Tenant permission rules on organizationA & organizationB
    await db.organization.update({
      where: { id: organizationA.id },
      data: {
        tenantPermissionRules: {
          'db:Space': { read: { rel: 'organization', action: 'read' } },
          'db:Contact': {
            read: { rule: { field: 'label', operator: Operator.equals, value: 'shared' } },
          },
        },
      },
    });
    await db.organization.update({
      where: { id: organizationB.id },
      data: {
        tenantPermissionRules: {
          'db:Space': { read: { rel: 'organization', action: 'read' } },
        },
      },
    });

    // Contacts with row-level permissionRules and tenantPermissionRules
    await createContact({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      label: 'shared',
      type: 'website',
      value: { url: 'https://shared.example.com' },
    });
    await createContact({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      label: 'private',
      type: 'website',
      value: { url: 'https://private.example.com' },
    });
    await createContact({
      ownerModel: 'Organization',
      organizationId: organizationB.id,
      label: 'row-opened',
      type: 'website',
      value: { url: 'https://row-opened.example.com' },
      permissionRules: { read: true },
    });

    // Entitlement-only token holding a direct entitlement on organizationPrivateProject and a path-anchored entitlement on organizationA's contacts
    const { entity: entitledToken } = await createToken({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      role: null,
      full: false,
      entitlements: [
        {
          sourceModel: 'Project',
          sourceId: organizationPrivateProject.id,
          resource: 'Project',
          actions: ['read'],
        },
        {
          sourceModel: 'Organization',
          sourceId: organizationA.id,
          resource: 'Contact',
          sourcePath: 'organization',
          where: { field: 'label', operator: 'equals', value: 'private' },
          actions: ['read'],
        },
      ],
    });
    const entitledTokenRow = {
      ...entitledToken,
      targetEntitlements: await db.entitlement.findMany({
        where: { targetModel: 'Token', targetTokenId: entitledToken.id },
      }),
      user: null,
      organization: organizationA,
      organizationUser: null,
      space: null,
      spaceUser: null,
      integration: null,
    };

    const actors: [string, Permix][] = [
      [
        'anonymous',
        await createInstalledPermix({
          user: null,
          token: null,
          organizationUsers: [],
          spaceUsers: [],
        }),
      ],
      [
        'outsider',
        await createInstalledPermix({
          user: outsider,
          token: null,
          organizationUsers: [],
          spaceUsers: [],
        }),
      ],
      [
        'organizationA owner',
        await createInstalledPermix({
          user: ownerSeatA.context.user,
          token: null,
          organizationUsers: [ownerSeatA.entity],
          spaceUsers: [],
        }),
      ],
      [
        'organizationA admin',
        await createInstalledPermix({
          user: adminSeatA.context.user,
          token: null,
          organizationUsers: [adminSeatA.entity],
          spaceUsers: [],
        }),
      ],
      [
        'organizationA member + spaceA member',
        await createInstalledPermix({
          user: memberSeatA.context.user,
          token: null,
          organizationUsers: [memberSeatA.entity],
          spaceUsers: [spaceMemberSeatA.entity],
        }),
      ],
      [
        'organizationA viewer (reaches spaceA via organizationA tenantPermissionRules)',
        await createInstalledPermix({
          user: viewerSeatA.context.user,
          token: null,
          organizationUsers: [viewerSeatA.entity],
          spaceUsers: [],
        }),
      ],
      [
        'organizationB member (CustomerRelationship grantee)',
        await createInstalledPermix({
          user: organizationBMemberSeat.context.user,
          token: null,
          organizationUsers: [organizationBMemberSeat.entity],
          spaceUsers: [],
        }),
      ],
      [
        'organizationB viewer (reaches spaceB-shared organizationA artifact via organizationB tenantPermissionRules)',
        await createInstalledPermix({
          user: organizationBViewerSeat.context.user,
          token: null,
          organizationUsers: [organizationBViewerSeat.entity],
          spaceUsers: [],
        }),
      ],
      [
        'entitlement-only token (direct Project + path-anchored where Contact)',
        await createInstalledPermix({
          user: null,
          token: entitledTokenRow,
          organizationUsers: [],
          spaceUsers: [],
        }),
      ],
      [
        'superadmin',
        await createInstalledPermix({
          user: superadmin,
          token: null,
          organizationUsers: [],
          spaceUsers: [],
        }),
      ],
    ];

    const models: [AccessorName, ActionRule][] = [
      ['project', 'read'],
      ['artifact', 'read'],
      ['artifactPlacement', 'read'],
      ['projectIntegration', { all: ['read', { rel: 'project', action: 'read' }] }],
      ['contact', 'read'],
    ];

    for (const [label, permix] of actors) {
      for (const [model, action] of models) {
        await assertDifferentialEquivalence(label, permix, model, action);
      }
    }
  }, 30_000);

  it('resolves column-to-column { __field } sentinels via executePrismaPlan on single-step plans', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: stranger } = await createUser();
    await db.organization.update({
      where: { id: organization.id },
      data: {
        tenantPermissionRules: {
          'db:Contact': {
            read: {
              rule: {
                all: [
                  { field: 'label', operator: Operator.exists },
                  { field: 'label', operator: Operator.equals, path: 'valueKey' },
                ],
              },
            },
          },
        },
      },
    });

    const { entity: matchingContact } = await createContact({
      ownerModel: 'Organization',
      organizationId: organization.id,
      type: 'website',
      value: { url: 'https://match.example.com' },
    });
    await db.contact.update({
      where: { id: matchingContact.id },
      data: { label: matchingContact.valueKey },
    });
    await createContact({
      ownerModel: 'Organization',
      organizationId: organization.id,
      label: 'different-from-valueKey',
      type: 'website',
      value: { url: 'https://other.example.com' },
    });

    const strangerPermix = await createInstalledPermix({
      user: stranger,
      token: null,
      organizationUsers: [],
      spaceUsers: [],
    });

    const where = await fetchAdmittedRecordsWhere(fakeContext(strangerPermix), 'contact', 'read');
    const rows = await db.contact.findMany({
      where: { AND: [{ organizationId: organization.id }, where] },
    });
    expect(rows.map((row) => row.id)).toEqual([matchingContact.id]);
  });

  it('quarantines invalid stored permissionRules on Contact and tenantPermissionRules in list reflection while single-record check() still throws 409', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: stranger } = await createUser();
    const { entity: goodContact } = await createContact({
      ownerModel: 'Organization',
      organizationId: organization.id,
      type: 'website',
      value: { url: 'https://good.example.com' },
      permissionRules: { read: true },
    });
    const { entity: poisonedContact } = await createContact({
      ownerModel: 'Organization',
      organizationId: organization.id,
      type: 'website',
      value: { url: 'https://poisoned.example.com' },
    });
    await db.contact.update({
      where: { id: poisonedContact.id },
      data: {
        permissionRules: {
          read: { rule: { field: 'renamedColumn', operator: 'equals', value: 'x' } },
        },
      },
    });
    await db.organization.update({
      where: { id: organization.id },
      data: {
        tenantPermissionRules: {
          'db:Contact': {
            read: { rule: { field: 'alsoRenamed', operator: 'equals', value: 'y' } },
          },
        },
      },
    });

    const strangerPermix = await createInstalledPermix({
      user: stranger,
      token: null,
      organizationUsers: [],
      spaceUsers: [],
    });

    const where = await fetchAdmittedRecordsWhere(fakeContext(strangerPermix), 'contact', 'read');
    const rows = await db.contact.findMany({
      where: { AND: [{ organizationId: organization.id }, where] },
    });
    expect(rows.map((row) => row.id)).toEqual([goodContact.id]);

    const [hydratedPoisoned] = await hydrateMany('contact', [
      poisonedContact as unknown as HydratedRecord,
    ]);
    if (!hydratedPoisoned) throw new Error('expected hydrated contact');
    expect(() => check(strangerPermix, 'contact', hydratedPoisoned, 'read')).toThrow(
      StoredPermissionRuleRefusedError,
    );
  });

  it('a rule that excludes values lists the records check() admits: tenant rule, row rule and entitlement', async () => {
    const seat = await createOrganizationUser({ role: 'viewer' });
    const organization = seat.context.organization;
    const { entity: otherOrganization } = await createOrganization();
    const { entity: stranger } = await createUser();
    const excluding = (field: string, value: string) => ({
      all: [
        { field, operator: Operator.exists },
        { field, operator: Operator.notIn, value: [value] },
      ],
    });
    await db.organization.update({
      where: { id: organization.id },
      data: {
        tenantPermissionRules: { 'db:Contact': { read: { rule: excluding('label', 'payroll') } } },
      },
    });

    const contactOf = async (
      organizationId: string,
      label: string | null,
      permissionRules?: Prisma.InputJsonObject,
    ) =>
      (
        await createContact({
          ownerModel: 'Organization',
          organizationId,
          label,
          type: 'website',
          value: { url: `https://${crypto.randomUUID()}.example.com` },
          ...(permissionRules ? { permissionRules } : {}),
        })
      ).entity.id;
    const ownRule = { read: { rule: excluding('label', 'legal') } };
    const admittedContactIds = [
      await contactOf(organization.id, 'public'),
      await contactOf(otherOrganization.id, 'public', ownRule),
    ];
    for (const label of ['payroll', null]) await contactOf(organization.id, label);
    for (const label of ['legal', null]) await contactOf(otherOrganization.id, label, ownRule);
    await contactOf(otherOrganization.id, 'public');

    const strangerPermix = await createInstalledPermix({
      user: stranger,
      token: null,
      organizationUsers: [],
      spaceUsers: [],
    });
    const listedOrganizationOwnedIds = async (
      permix: Permix,
      model: 'contact' | 'integration',
      action: string,
    ) => {
      const where = await fetchAdmittedRecordsWhere(fakeContext(permix), model, action);
      const rows = (await db
        .delegate(model)
        .findMany({ where: { AND: [{ ownerModel: 'Organization' }, where] } })) as { id: string }[];
      return rows.map(({ id }) => id).sort();
    };
    await assertDifferentialEquivalence('stranger', strangerPermix, 'contact');
    expect(await listedOrganizationOwnedIds(strangerPermix, 'contact', 'read')).toEqual(
      admittedContactIds.sort(),
    );

    const integrationOf = async (organizationId: string, provider: 'slack' | 'linear' | null) =>
      (await createIntegration({ ownerModel: 'Organization', organizationId, provider })).entity.id;
    const linearId = await integrationOf(organization.id, 'linear');
    for (const provider of ['slack', null] as const) await integrationOf(organization.id, provider);
    await integrationOf(otherOrganization.id, 'linear');
    const entitledPermix = await createInstalledPermix({
      user: seat.context.user,
      token: null,
      organizationUsers: [
        {
          ...seat.entity,
          organization,
          targetEntitlements: [
            {
              ...entitlementInputFor(
                'db:Integration',
                ['db:Organization', organization.id, 'organization'],
                ['delete'],
              ),
              where: excluding('provider', 'slack'),
            },
          ],
        },
      ],
      spaceUsers: [],
    });
    await assertDifferentialEquivalence('entitled viewer', entitledPermix, 'integration', 'delete');
    expect(await listedOrganizationOwnedIds(entitledPermix, 'integration', 'delete')).toEqual([
      linearId,
    ]);
  });

  it('caches tenantPermissionRules through fetchThroughCache (with write invalidation and deleted-scope bypass) and scopes rootWhere rowRuleShapes', async () => {
    const { entity: organizationA } = await createOrganization();
    const { entity: organizationB } = await createOrganization();
    const { entity: contactA } = await createContact({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      type: 'website',
      value: { url: 'https://a.example.com' },
    });
    const { entity: contactB } = await createContact({
      ownerModel: 'Organization',
      organizationId: organizationB.id,
      type: 'website',
      value: { url: 'https://b.example.com' },
    });
    await db.contact.update({
      where: { id: contactA.id },
      data: { permissionRules: { read: true } },
    });
    await db.contact.update({
      where: { id: contactB.id },
      data: {
        permissionRules: { read: { rule: { field: 'label', operator: 'equals', value: 'b' } } },
      },
    });
    const { entity: stranger } = await createUser();
    const strangerPermix = await createInstalledPermix({
      user: stranger,
      token: null,
      organizationUsers: [],
      spaceUsers: [],
    });

    const callsByAccessor: Record<string, number> = {};
    const originalDelegate = db.delegate.bind(db);
    const countingDb = Object.create(db, {
      delegate: {
        value: (accessor: AccessorName) => {
          const delegate = originalDelegate(accessor);
          return new Proxy(delegate, {
            get(target, prop, receiver) {
              if (prop === 'findMany') {
                return (...args: unknown[]) => {
                  callsByAccessor[accessor] = (callsByAccessor[accessor] ?? 0) + 1;
                  return (target.findMany as (...a: unknown[]) => unknown)(...args);
                };
              }
              return Reflect.get(target, prop, receiver);
            },
          });
        },
      },
    });
    const requestContext = {
      get: (key: string) => {
        if (key === 'permix') return strangerPermix;
        if (key === 'db') return countingDb;
        return undefined;
      },
    } as unknown as Context<AppEnv>;

    await fetchAdmittedRecordsWhere(requestContext, 'artifact', 'read');
    const organizationCallsAfterFirst = callsByAccessor.organization ?? 0;
    const spaceCallsAfterFirst = callsByAccessor.space ?? 0;
    const userCallsAfterFirst = callsByAccessor.user ?? 0;
    expect(organizationCallsAfterFirst).toBe(1);
    expect(spaceCallsAfterFirst).toBe(1);
    expect(userCallsAfterFirst).toBe(1);

    // Warm Redis cache hit on repeated calls without issuing extra DB queries.
    await fetchAdmittedRecordsWhere(requestContext, 'artifact', 'manage');
    expect(callsByAccessor.organization ?? 0).toBe(organizationCallsAfterFirst);
    expect(callsByAccessor.space ?? 0).toBe(spaceCallsAfterFirst);
    expect(callsByAccessor.user ?? 0).toBe(userCallsAfterFirst);

    // Switching to db.withDeleted bypasses the withoutDeleted Redis cache.
    await db.withDeleted(() => fetchAdmittedRecordsWhere(requestContext, 'artifact', 'read'));
    expect(callsByAccessor.organization ?? 0).toBe(organizationCallsAfterFirst + 1);
    expect(callsByAccessor.space ?? 0).toBe(spaceCallsAfterFirst + 1);
    expect(callsByAccessor.user ?? 0).toBe(userCallsAfterFirst + 1);

    // Updating tenantPermissionRules (including inside db.txn) invalidates the cache on the same Context.
    const { entity: artifactA } = await createArtifact({
      ownerModel: 'Organization',
      organizationId: organizationA.id,
      kind: 'file',
      name: 'shared-via-tenant-rule',
    });
    const beforeRuleWhere = await fetchAdmittedRecordsWhere(requestContext, 'artifact', 'read');
    const beforeRuleRows = await db.artifact.findMany({
      where: { AND: [{ id: artifactA.id }, beforeRuleWhere] },
    });
    expect(beforeRuleRows).toEqual([]);

    await db.txn(() =>
      db.organization.update({
        where: { id: organizationA.id },
        data: {
          tenantPermissionRules: {
            'db:Artifact': {
              read: {
                rule: { field: 'name', operator: 'equals', value: 'shared-via-tenant-rule' },
              },
            },
          },
        },
      }),
    );

    const afterRuleWhere = await fetchAdmittedRecordsWhere(requestContext, 'artifact', 'read');
    const afterRuleRows = await db.artifact.findMany({
      where: { AND: [{ id: artifactA.id }, afterRuleWhere] },
    });
    expect(afterRuleRows.map((row) => row.id)).toEqual([artifactA.id]);

    // Clearing tenantPermissionRules back to DbNull invalidates the cached rules via previous row.
    await db.organization.update({
      where: { id: organizationA.id },
      data: { tenantPermissionRules: Prisma.DbNull },
    });
    const afterClearWhere = await fetchAdmittedRecordsWhere(requestContext, 'artifact', 'read');
    const afterClearRows = await db.artifact.findMany({
      where: { AND: [{ id: artifactA.id }, afterClearWhere] },
    });
    expect(afterClearRows).toEqual([]);

    // rootWhere is ANDed directly into the returned predicate so callers never need to re-AND it manually.
    const scopedWhere = await fetchAdmittedRecordsWhere(requestContext, 'contact', 'read', {
      rootWhere: { ownerModel: 'Organization', organizationId: organizationA.id },
    });
    const organizationARows = await db.contact.findMany({ where: scopedWhere });
    expect(organizationARows.map((row) => row.id)).toEqual([contactA.id]);
    expect(JSON.stringify(scopedWhere)).not.toContain('"label"');
  });
});
