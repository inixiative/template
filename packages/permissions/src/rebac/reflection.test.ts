import { describe, expect, it } from 'bun:test';
import { check as checkCondition, Operator } from '@inixiative/json-rules';
import type { HydratedRecord } from '@template/db';
import {
  ActorModel,
  createPermissions,
  installPermissions,
  permissionsOfUser,
} from '@template/permissions';
import { admittedActors, admittedRecords, check } from '@template/permissions/rebac';
import { reachableResourcesFrom } from '@template/permissions/rebac/reachableResources';
import { schemaMap } from '@template/permissions/rebac/schema';
import { StoredPermissionRuleRefusedError } from '@template/permissions/rebac/storedPermissionRuleRefusedError';
import { scopedTenantPermissionRules } from '@template/permissions/rebac/tenantPermissionRules';

const createUserPermix = async (
  userId: string,
  organizations: { organizationId: string; role: 'owner' | 'admin' | 'member' | 'viewer' }[] = [],
  spaces: { spaceId: string; role: 'owner' | 'admin' | 'member' | 'viewer' }[] = [],
) => {
  const permix = createPermissions();
  permix.setActor({ model: ActorModel.User, record: { id: userId } });
  await installPermissions(permix, permissionsOfUser(userId, organizations, spaces));
  return permix;
};

describe('admittedRecords & admittedActors wrappers', () => {
  it('admittedRecords matches check() on Project across owner kinds and access levels', async () => {
    const memberPermix = await createUserPermix('u1', [{ organizationId: 'o1', role: 'member' }]);
    const condition = admittedRecords(memberPermix, 'project', 'read');

    const rows: HydratedRecord[] = [
      {
        id: 'p1',
        ownerModel: 'Organization',
        organizationId: 'o1',
        organization: { id: 'o1' },
        readAccess: 'private',
        operateAccess: 'private',
      },
      {
        id: 'p2',
        ownerModel: 'Organization',
        organizationId: 'o1',
        organization: { id: 'o1' },
        readAccess: 'tenant',
        operateAccess: 'private',
      },
      {
        id: 'p3',
        ownerModel: 'Organization',
        organizationId: 'o1',
        organization: { id: 'o1' },
        readAccess: 'private',
        operateAccess: 'tenant',
      },
      {
        id: 'p4',
        ownerModel: 'Organization',
        organizationId: 'o2',
        organization: { id: 'o2' },
        readAccess: 'public',
        operateAccess: 'private',
      },
      {
        id: 'p5',
        ownerModel: 'OrganizationUser',
        organizationId: 'o1',
        userId: 'u1',
        organization: { id: 'o1' },
        organizationUser: { id: 'ou1', organizationId: 'o1', userId: 'u1', user: { id: 'u1' } },
        readAccess: 'private',
        operateAccess: 'private',
      },
      {
        id: 'p6',
        ownerModel: 'OrganizationUser',
        organizationId: 'o1',
        userId: 'u2',
        organization: { id: 'o1' },
        organizationUser: { id: 'ou2', organizationId: 'o1', userId: 'u2', user: { id: 'u2' } },
        readAccess: 'private',
        operateAccess: 'private',
      },
    ];

    for (const row of rows) {
      expect(checkCondition(condition, row) === true).toBe(
        check(memberPermix, 'project', row, 'read'),
      );
    }
  });

  it('admittedRecords respects Contact rowRuleShapes and scoped tenantPermissionRules', async () => {
    const stranger = await createUserPermix('u-stranger');
    const organizationRules = scopedTenantPermissionRules(
      [
        {
          model: 'Organization',
          id: 'o1',
          tenantPermissionRules: {
            'db:Contact': {
              read: { rule: { field: 'label', operator: Operator.equals, value: 'pub' } },
            },
          },
        },
      ],
      { schemaMap },
    );
    const rowShape = { read: true };
    const condition = admittedRecords(stranger, 'contact', 'read', {
      additionalRules: organizationRules,
      rowRuleShapes: { 'db:Contact': [rowShape] },
    });

    const rows: HydratedRecord[] = [
      {
        id: 'c1',
        ownerModel: 'Organization',
        organizationId: 'o1',
        organization: {
          id: 'o1',
          tenantPermissionRules: {
            'db:Contact': {
              read: { rule: { field: 'label', operator: Operator.equals, value: 'pub' } },
            },
          },
        },
        label: 'pub',
        permissionRules: null,
      },
      {
        id: 'c2',
        ownerModel: 'Organization',
        organizationId: 'o1',
        organization: {
          id: 'o1',
          tenantPermissionRules: {
            'db:Contact': {
              read: { rule: { field: 'label', operator: Operator.equals, value: 'pub' } },
            },
          },
        },
        label: 'priv',
        permissionRules: null,
      },
      {
        id: 'c3',
        ownerModel: 'Organization',
        organizationId: 'o2',
        organization: { id: 'o2' },
        label: 'priv',
        permissionRules: rowShape,
      },
    ];

    for (const row of rows) {
      expect(checkCondition(condition, row) === true).toBe(check(stranger, 'contact', row, 'read'));
    }
  });

  it('admittedActors reflects grants and entitlement candidates for a hydrated record', () => {
    const project: HydratedRecord = {
      id: 'p1',
      ownerModel: 'Organization',
      organizationId: 'o1',
      organization: { id: 'o1' },
      readAccess: 'tenant',
      operateAccess: 'private',
    };
    const result = admittedActors('project', project, 'read');
    expect(result.requirement).not.toBe(false);
    expect(result.requirement).not.toBe(true);
    expect(result.entitlementCandidates.some((c) => c.resource === 'db:Project')).toBe(true);
    expect(result.entitlementCandidates.some((c) => c.resource === 'db:Organization')).toBe(true);
  });

  it('admittedActors includes hydrated tenantPermissionRules automatically', () => {
    const contact: HydratedRecord = {
      id: 'c1',
      ownerModel: 'Organization',
      organizationId: 'o1',
      organization: {
        id: 'o1',
        tenantPermissionRules: { 'db:Contact': { read: true } },
      },
      permissionRules: null,
    };
    const result = admittedActors('contact', contact, 'read');
    expect(result.requirement).toBe(true);
    expect(result.entitlementCandidates).toEqual([]);
  });

  it('scopedTenantPermissionRules quarantines invalid rules when callback is given and isolates cross-tenant cycles', () => {
    const badTenants = [
      {
        model: 'Organization' as const,
        id: 'o1',
        tenantPermissionRules: {
          'db:Contact': {
            read: { rule: { field: 'renamedColumn', operator: Operator.equals, value: 'x' } },
          },
          'db:Space': {
            read: { rel: 'organization', action: 'read' },
          },
        },
      },
    ];
    expect(() => scopedTenantPermissionRules(badTenants, { schemaMap })).toThrow(
      StoredPermissionRuleRefusedError,
    );

    const quarantined: string[] = [];
    const quarantinedRules = scopedTenantPermissionRules(badTenants, {
      schemaMap,
      onInvalidTenantPermissionRule: ({ resource, action }) =>
        quarantined.push(`${resource}.${action}`),
    });
    expect(quarantined).toEqual(['db:Contact.read']);
    expect(quarantinedRules['db:Contact']).toBeUndefined();
    expect(quarantinedRules['db:Space']?.read).toBeDefined();

    // Cross-tenant delegation cycle (oA: create -> read, oB: read -> create) must quarantine only
    // oB's conflicting rule and keep innocent oC's valid rule intact.
    const cyclicQuarantined: string[] = [];
    const cyclicRules = scopedTenantPermissionRules(
      [
        {
          model: 'Organization',
          id: 'oA',
          tenantPermissionRules: { 'db:Artifact': { create: 'read' } },
        },
        {
          model: 'Organization',
          id: 'oB',
          tenantPermissionRules: { 'db:Artifact': { read: 'create' } },
        },
        {
          model: 'Organization',
          id: 'oC',
          tenantPermissionRules: {
            'db:Artifact': {
              read: { rule: { field: 'name', operator: Operator.equals, value: 'public-note' } },
            },
          },
        },
      ],
      {
        schemaMap,
        onInvalidTenantPermissionRule: ({ tenantId, resource, action }) =>
          cyclicQuarantined.push(`${tenantId}:${resource}.${action}`),
      },
    );
    expect(cyclicQuarantined).toEqual(['oB:db:Artifact.read']);
    expect(JSON.stringify(cyclicRules['db:Artifact']?.read)).toContain('oC');
    expect(JSON.stringify(cyclicRules['db:Artifact']?.read)).not.toContain('oB');
  });

  it('check() binds each tenant strictly to the resource it governs and rejects row+tenant cycles with 409', async () => {
    const ownerPermix = await createUserPermix('u-owner', [
      { organizationId: 'oA', role: 'owner' },
    ]);

    // Organization B (a cross-org grantee) carrying a broken db:Artifact rule must NOT block
    // Organization A from reading its own artifact.
    const crossTenantArtifact: HydratedRecord = {
      id: 'art1',
      ownerModel: 'Organization',
      organizationId: 'oA',
      organization: { id: 'oA' },
      effectiveReadAccess: 'private',
      effectiveOperateAccess: 'private',
      artifactEffectivePermissions: [
        {
          id: 'aep1',
          artifactPermission: {
            id: 'ap1',
            expiresAt: null,
            granteeModel: 'Organization',
            granteeOrganizationId: 'oB',
            granteeOrganization: {
              id: 'oB',
              tenantPermissionRules: {
                'db:Artifact': {
                  read: {
                    rule: { field: 'nonexistentColumn', operator: Operator.equals, value: 'x' },
                  },
                },
              },
            },
          },
        },
      ],
    };
    expect(check(ownerPermix, 'artifact', crossTenantArtifact, 'read')).toBe(true);

    // Member-owned artifact must NOT read or fail on its organization's broken db:Artifact rule.
    const memberPermix = await createUserPermix('u-member', [
      { organizationId: 'oA', role: 'member' },
    ]);
    const memberArtifact: HydratedRecord = {
      id: 'art2',
      ownerModel: 'OrganizationUser',
      organizationId: 'oA',
      userId: 'u-member',
      organization: {
        id: 'oA',
        tenantPermissionRules: {
          'db:Artifact': {
            read: { rule: { field: 'nonexistentColumn', operator: Operator.equals, value: 'x' } },
          },
        },
      },
      organizationUser: {
        id: 'ou-member',
        organizationId: 'oA',
        userId: 'u-member',
        user: { id: 'u-member' },
      },
      effectiveReadAccess: 'private',
      effectiveOperateAccess: 'private',
      artifactEffectivePermissions: [],
    };
    expect(check(memberPermix, 'artifact', memberArtifact, 'read')).toBe(true);

    // A Contact row whose own permissionRules cycles with its organization's tenantPermissionRules
    // must throw StoredPermissionRuleRefusedError (HTTP 409), never a raw Error (HTTP 500).
    const strangerPermix = await createUserPermix('u-stranger');
    const cyclicContact: HydratedRecord = {
      id: 'c-cyclic',
      ownerModel: 'Organization',
      organizationId: 'oA',
      organization: {
        id: 'oA',
        tenantPermissionRules: { 'db:Contact': { read: 'create' } },
      },
      permissionRules: { create: 'read' },
    };
    expect(() => check(strangerPermix, 'contact', cyclicContact, 'read')).toThrow(
      StoredPermissionRuleRefusedError,
    );
  });

  it('reachableResourcesFrom traverses ListCheck conditions and inline extraRule hops', () => {
    const fromArtifact = reachableResourcesFrom(schemaMap, 'db:Artifact');
    expect(fromArtifact.has('db:Artifact')).toBe(true);
    expect(fromArtifact.has('db:ArtifactEffectivePermission')).toBe(true);
    expect(fromArtifact.has('db:ArtifactPermission')).toBe(true);
    expect(fromArtifact.has('db:CustomerRelationship')).toBe(true);
    expect(fromArtifact.has('db:Space')).toBe(true);

    const fromProject = reachableResourcesFrom(schemaMap, 'db:Project');
    expect(fromProject.has('db:Space')).toBe(true);
    expect(fromProject.has('db:Contact')).toBe(false);

    const fromOrganizationWithExtra = reachableResourcesFrom(schemaMap, 'db:Organization', {
      rel: 'contacts',
      arrayOperator: 'any',
      condition: 'read',
    });
    expect(fromOrganizationWithExtra.has('db:Contact')).toBe(true);
  });
});
