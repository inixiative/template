import { describe, expect, it } from 'bun:test';
import { check as checkCondition, Operator } from '@inixiative/json-rules';
import { validateActionRule } from '@inixiative/permissions';
import type { HydratedRecord } from '@template/db';
import { BINDABLE_OWNER_MODELS } from '@template/db/registries/polymorphicAxisPointsAt';
import { modelNames, resourceOfModel } from '@template/db/utils/modelNames';
import { relationsToTenantOnSides } from '@template/db/utils/tenantRowsAbove';
import {
  ActorModel,
  applyPermissions,
  createPermissions,
  permissionsOfUser,
} from '@template/permissions';
import { admittedActors, admittedRecords, check } from '@template/permissions/rebac';
import { schemaMap } from '@template/permissions/rebac/schema';
import {
  scopedTenantPermissionRules,
  type TenantPermissionRulesRow,
  type TenantResourceBinding,
} from '@template/permissions/rebac/scopedTenantPermissionRules';
import { scopeRuleToTenant } from '@template/permissions/rebac/scopeRuleToTenant';
import { StoredPermissionRuleRefusedError } from '@template/permissions/rebac/storedPermissionRuleRefusedError';
import { actionsTenantMayExtend } from '@template/permissions/rebac/tenantPermissionRulesLens';

const bindingsOf = (tenants: readonly TenantPermissionRulesRow[]): TenantResourceBinding[] =>
  tenants.flatMap((tenant) =>
    Object.keys((tenant.tenantPermissionRules ?? {}) as Record<string, unknown>).map(
      (resource) => ({ tenant, resource }),
    ),
  );

const createUserPermix = async (
  userId: string,
  organizations: { organizationId: string; role: 'owner' | 'admin' | 'member' | 'viewer' }[] = [],
  spaces: { spaceId: string; role: 'owner' | 'admin' | 'member' | 'viewer' }[] = [],
) => {
  const permix = createPermissions();
  permix.setActor({ model: ActorModel.User, record: { id: userId } });
  await applyPermissions(permix, permissionsOfUser(userId, organizations, spaces));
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
      bindingsOf([
        {
          model: 'Organization',
          id: 'o1',
          tenantPermissionRules: {
            'db:Contact': {
              read: { rule: { field: 'label', operator: Operator.equals, value: 'pub' } },
            },
          },
        },
      ]),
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

  it("a tenant rule that excludes a value opens only its own tenant's records, even to someone who reads both organizations", async () => {
    const tenantPermissionRules = {
      'db:Space': {
        read: {
          all: [
            { rel: 'organization', action: 'read' },
            {
              rule: {
                all: [
                  { field: 'name', operator: Operator.exists },
                  { field: 'name', operator: Operator.notEquals, value: 'Payroll' },
                ],
              },
            },
          ],
        },
      },
    };
    const additionalRules = scopedTenantPermissionRules(
      bindingsOf([{ model: 'Organization', id: 'o1', tenantPermissionRules }]),
      { schemaMap },
    );
    const spaceOf = (organizationId: string, name: string | null | undefined): HydratedRecord => ({
      id: `${organizationId}-${name}`,
      name,
      organizationId,
      organization: {
        id: organizationId,
        ...(organizationId === 'o1' ? { tenantPermissionRules } : {}),
      },
    });
    const spaces = ['o1', 'o2'].flatMap((organizationId) =>
      ['Roadmap', 'Payroll', null, undefined].map((name) => spaceOf(organizationId, name)),
    );

    for (const { organizationIds, readable } of [
      { organizationIds: ['o1', 'o2'], readable: ['o1-Roadmap'] },
      { organizationIds: ['o1'], readable: ['o1-Roadmap'] },
      { organizationIds: ['o2'], readable: [] },
      { organizationIds: [], readable: [] },
    ]) {
      const permix = await createUserPermix(
        'u-viewer',
        organizationIds.map((organizationId) => ({ organizationId, role: 'viewer' })),
      );
      const condition = admittedRecords(permix, 'space', 'read', { additionalRules });
      const idsWhere = (admits: (space: HydratedRecord) => boolean) =>
        spaces.filter(admits).map(({ id }) => id);
      expect(idsWhere((space) => check(permix, 'space', space, 'read'))).toEqual(readable);
      expect(idsWhere((space) => checkCondition(condition, space) === true)).toEqual(readable);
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
    expect(() => scopedTenantPermissionRules(bindingsOf(badTenants), { schemaMap })).toThrow(
      StoredPermissionRuleRefusedError,
    );

    const quarantined: string[] = [];
    const quarantinedRules = scopedTenantPermissionRules(bindingsOf(badTenants), {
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
      bindingsOf([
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
      ]),
      {
        schemaMap,
        onInvalidTenantPermissionRule: ({ tenantId, resource, action }) =>
          cyclicQuarantined.push(`${tenantId}:${resource}.${action}`),
      },
    );
    expect(cyclicQuarantined).toEqual(['oB:db:Artifact.read']);
    expect(JSON.stringify(cyclicRules['db:Artifact']?.read)).toContain('oC');
    expect(JSON.stringify(cyclicRules['db:Artifact']?.read)).not.toContain('oB');

    // Lens-hidden actions must not poison visible actions, while in-lens self-cycles refuse both halves.
    const lensFilteredRules = scopedTenantPermissionRules(
      bindingsOf([
        {
          model: 'Organization',
          id: 'o-hidden',
          tenantPermissionRules: {
            'db:Artifact': { read: 'delete', delete: 'read' },
          },
        },
      ]),
      { schemaMap },
    );
    expect(lensFilteredRules['db:Artifact']?.read).toBeDefined();
    expect(lensFilteredRules['db:Artifact']?.delete).toBeUndefined();

    const selfCycleQuarantined: string[] = [];
    const selfCycleRules = scopedTenantPermissionRules(
      bindingsOf([
        {
          model: 'Organization',
          id: 'o-self',
          tenantPermissionRules: {
            'db:Artifact': { read: 'create', create: 'read' },
          },
        },
      ]),
      {
        schemaMap,
        onInvalidTenantPermissionRule: ({ action }) => selfCycleQuarantined.push(action),
      },
    );
    expect(selfCycleQuarantined).toEqual(['read', 'create']);
    expect(selfCycleRules['db:Artifact']).toBeUndefined();

    // Malformed non-nullish stored JSON must throw in check mode and report in quarantine mode.
    const badRootBinding = {
      tenant: { model: 'Organization' as const, id: 'o-bad-root', tenantPermissionRules: 'bad' },
      resource: 'db:Contact',
    };
    const badResourceBinding = {
      tenant: {
        model: 'Organization' as const,
        id: 'o-bad-resource',
        tenantPermissionRules: { 'db:Contact': true },
      },
      resource: 'db:Contact',
    };
    expect(() => scopedTenantPermissionRules([badRootBinding], { schemaMap })).toThrow(
      StoredPermissionRuleRefusedError,
    );
    expect(() => scopedTenantPermissionRules([badResourceBinding], { schemaMap })).toThrow(
      StoredPermissionRuleRefusedError,
    );
    const malformedQuarantined: string[] = [];
    scopedTenantPermissionRules([badRootBinding, badResourceBinding], {
      schemaMap,
      onInvalidTenantPermissionRule: ({ tenantId, resource, action }) =>
        malformedQuarantined.push(`${tenantId}:${resource}.${action}`),
    });
    expect(malformedQuarantined).toEqual([
      'o-bad-root:db:Contact.*',
      'o-bad-resource:db:Contact.*',
    ]);
  });

  it('scopeRuleToTenant produces valid rules for every (tenantModel, resource) shown by the tenant lens and User non-ownerModel rows', () => {
    for (const tenantModel of BINDABLE_OWNER_MODELS) {
      for (const modelName of modelNames) {
        const resource = resourceOfModel(modelName);
        const [firstExtendableAction] = actionsTenantMayExtend(tenantModel, resource);
        if (!firstExtendableAction) continue;
        const ownSides = relationsToTenantOnSides(modelName, tenantModel);
        const sampleRule = ownSides[0] ? { rel: ownSides[0], action: 'read' } : true;
        const scopedRule = scopeRuleToTenant(tenantModel, 't1', resource, sampleRule);
        expect(
          validateActionRule(scopedRule, {
            schemaMap,
            resource,
            action: firstExtendableAction,
          }),
        ).toEqual({ ok: true, errors: [] });
      }
    }

    // Non-ownerModel model with user + organizationId (e.g. OrganizationUser): isNull guard must pair with `id exists`.
    const scopedUserGuard = scopeRuleToTenant('User', 'u1', 'db:OrganizationUser', true);
    expect(
      validateActionRule(scopedUserGuard, {
        schemaMap,
        resource: 'db:OrganizationUser',
        action: 'read',
      }),
    ).toEqual({ ok: true, errors: [] });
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

  it('admittedRecords matches check() on EmailTemplate and EmailComponent across owner tiers and anonymous actors', async () => {
    const memberPermix = await createUserPermix('u1', [{ organizationId: 'o1', role: 'viewer' }]);
    const anonymousPermix = createPermissions();

    const rows: HydratedRecord[] = [
      { id: 't-default', ownerModel: 'default' },
      { id: 't-admin', ownerModel: 'admin' },
      { id: 't-own-user', ownerModel: 'User', userId: 'u1', user: { id: 'u1' } },
      { id: 't-other-user', ownerModel: 'User', userId: 'u2', user: { id: 'u2' } },
      {
        id: 't-org',
        ownerModel: 'Organization',
        organizationId: 'o1',
        organization: { id: 'o1' },
      },
      {
        id: 't-other-org',
        ownerModel: 'Organization',
        organizationId: 'o2',
        organization: { id: 'o2' },
      },
      {
        id: 't-own-member',
        ownerModel: 'OrganizationUser',
        organizationId: 'o1',
        userId: 'u1',
        organizationUser: { id: 'ou1', organizationId: 'o1', userId: 'u1', user: { id: 'u1' } },
      },
      {
        id: 't-peer-member',
        ownerModel: 'OrganizationUser',
        organizationId: 'o1',
        userId: 'u2',
        organizationUser: { id: 'ou2', organizationId: 'o1', userId: 'u2', user: { id: 'u2' } },
      },
    ];

    for (const model of ['emailTemplate', 'emailComponent'] as const) {
      for (const permix of [memberPermix, anonymousPermix]) {
        const condition = admittedRecords(permix, model, 'read');
        for (const row of rows) {
          expect(checkCondition(condition, row) === true).toBe(check(permix, model, row, 'read'));
        }
      }
    }
  });
});
