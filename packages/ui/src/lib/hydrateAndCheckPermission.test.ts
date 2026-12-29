import { afterEach, describe, expect, it } from 'bun:test';
import { pseudoRecord } from '@template/db/utils/pseudoRecord';
import type { MeReadResponses } from '@template/sdk';
import { hydrateAndCheckPermission } from '@template/ui/lib/hydrateAndCheckPermission';
import { hydrateRecordForPermissions } from '@template/ui/lib/permissionHydration';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { buildIntegrationSummaryRecord } from '@template/ui/test/buildIntegrationSummaryRecord';
import { buildProjectIntegrationRecord } from '@template/ui/test/buildProjectIntegrationRecord';
import { buildProjectRecord } from '@template/ui/test/buildProjectRecord';
import { keyBy } from 'es-toolkit';

type Me = MeReadResponses[200]['data'];

const installActor = async (me: Me, context: TenantContext) => {
  useAppStore.setState((state) => ({
    auth: {
      ...state.auth,
      user: me,
      organizations: keyBy(me.organizations ?? [], (item) => item.id),
      organizationUsers: keyBy(me.organizationUsers ?? [], (item) => item.organizationId),
      spaces: keyBy(me.spaces ?? [], (item) => item.id),
      spaceUsers: keyBy(me.spaceUsers ?? [], (item) => item.spaceId),
      isAuthenticated: true,
    },
    tenant: { ...state.tenant, context },
  }));
  await useAppStore.getState().permissions.installPermissionsForUser(me);
};

const clearStore = () => {
  useAppStore.getState().permissions.clear();
  useAppStore.setState((state) => ({
    auth: {
      ...state.auth,
      user: null,
      organizations: null,
      organizationUsers: null,
      spaces: null,
      spaceUsers: null,
      isAuthenticated: false,
    },
    tenant: { ...state.tenant, context: { type: 'public' } },
  }));
};

describe('hydrateRecordForPermissions', () => {
  afterEach(() => {
    clearStore();
  });

  it('hydrates space.organization, organizationUser, spaceUser, owned models, and projectIntegration from auth/context', async () => {
    const { me, organizationId, spaceId } = await buildActorInSpace({
      organization: 'admin',
      space: 'owner',
    });
    const org = me.organizations[0]!;
    const space = me.spaces[0]!;
    const context: TenantContext = { type: 'space', organization: org, space };
    await installActor(me, context);
    const { auth } = useAppStore.getState();

    const hydratedSpace = hydrateRecordForPermissions(
      'space',
      { id: spaceId, organizationId },
      auth,
      context,
    );
    expect((hydratedSpace.organization as { id: string }).id).toBe(organizationId);

    const hydratedOrgUser = hydrateRecordForPermissions(
      'organizationUser',
      { id: 'ou-1', organizationId, userId: me.id },
      auth,
      context,
    );
    expect((hydratedOrgUser.user as { id: string }).id).toBe(me.id);
    expect((hydratedOrgUser.organization as { id: string }).id).toBe(organizationId);

    const hydratedSpaceUser = hydrateRecordForPermissions(
      'spaceUser',
      { id: 'su-1', organizationId, spaceId, userId: me.id },
      auth,
      context,
    );
    expect((hydratedSpaceUser.user as { id: string }).id).toBe(me.id);
    expect((hydratedSpaceUser.space as { id: string; organization: { id: string } }).id).toBe(
      spaceId,
    );
    expect((hydratedSpaceUser.space as { organization: { id: string } }).organization.id).toBe(
      organizationId,
    );

    const project = await buildProjectRecord('Space member project', {
      ownerModel: 'SpaceUser',
      organizationId,
      spaceId,
      userId: me.id,
    });
    const hydratedProject = hydrateRecordForPermissions('project', project, auth, context);
    expect((hydratedProject.space as { organization: { id: string } }).organization.id).toBe(
      organizationId,
    );
    expect((hydratedProject.spaceUser as { spaceId: string; userId: string }).spaceId).toBe(
      spaceId,
    );

    const integration = await buildIntegrationSummaryRecord({
      name: 'Org GitHub',
      ownerModel: 'Organization',
      organizationId,
    });
    const projectIntegration = await buildProjectIntegrationRecord(project, integration);
    const hydratedLink = hydrateRecordForPermissions(
      'projectIntegration',
      { ...projectIntegration, project },
      auth,
      context,
    );
    expect(
      (hydratedLink.project as { space: { organization: { id: string } } }).space.organization.id,
    ).toBe(organizationId);
    expect((hydratedLink.integration as { organization: { id: string } }).organization.id).toBe(
      organizationId,
    );
  });

  it('passes through user and organization records without mutating them', () => {
    const emptyAuth = {
      user: null,
      organizations: null,
      organizationUsers: null,
      spaces: null,
      spaceUsers: null,
    };
    const user = { id: 'user-1' };
    const org = { id: 'org-1' };

    expect(hydrateRecordForPermissions('user', user, emptyAuth)).toBe(user);
    expect(hydrateRecordForPermissions('organization', org, emptyAuth)).toBe(org);
  });
});

describe('hydrateAndCheckPermission', () => {
  afterEach(() => {
    clearStore();
  });

  it('returns false for null or undefined records', async () => {
    const { me } = await buildActorInOrganization('owner');
    const context: TenantContext = { type: 'organization', organization: me.organizations[0]! };
    await installActor(me, context);
    const { auth, permissions } = useAppStore.getState();

    expect(hydrateAndCheckPermission(permissions, 'project', null, 'manage', auth)).toBe(false);
    expect(hydrateAndCheckPermission(permissions, 'project', undefined, 'manage', auth)).toBe(
      false,
    );
  });

  it('evaluates create on a space project pseudo-record using org inheritance', async () => {
    const { me, organizationId, spaceId } = await buildActorInSpace({
      organization: 'owner',
      space: 'viewer',
    });
    const context: TenantContext = {
      type: 'space',
      organization: me.organizations[0]!,
      space: me.spaces[0]!,
    };
    await installActor(me, context);
    const { auth, permissions } = useAppStore.getState();

    const candidate = pseudoRecord('Project', {
      ownerModel: 'Space',
      userId: null,
      organizationId,
      spaceId,
    });

    // Org owner inherits space manage/create through hydrated space.organization.
    expect(
      hydrateAndCheckPermission(permissions, 'project', candidate, 'create', auth, context),
    ).toBe(true);
  });

  it('evaluates delete on organizationUser records without manual relation stitching', async () => {
    const { me, buildOrganizationMember } = await buildActorInOrganization('owner');
    const otherMember = await buildOrganizationMember('Member');
    const context: TenantContext = { type: 'organization', organization: me.organizations[0]! };
    await installActor(me, context);
    const { auth, permissions } = useAppStore.getState();

    expect(
      hydrateAndCheckPermission(
        permissions,
        'organizationUser',
        otherMember.organizationUser,
        'delete',
        auth,
        context,
      ),
    ).toBe(true);
  });

  it('denies project manage for a viewer while allowing read on tenant-readable projects', async () => {
    const { me, organizationId } = await buildActorInOrganization('viewer');
    const context: TenantContext = { type: 'organization', organization: me.organizations[0]! };
    await installActor(me, context);
    const { auth, permissions } = useAppStore.getState();
    const privateProject = await buildProjectRecord('Private org project', {
      ownerModel: 'Organization',
      organizationId,
    });
    const tenantProject = { ...privateProject, readAccess: 'tenant' };

    expect(
      hydrateAndCheckPermission(permissions, 'project', privateProject, 'manage', auth, context),
    ).toBe(false);
    expect(
      hydrateAndCheckPermission(permissions, 'project', privateProject, 'read', auth, context),
    ).toBe(false);
    expect(
      hydrateAndCheckPermission(permissions, 'project', tenantProject, 'manage', auth, context),
    ).toBe(false);
    expect(
      hydrateAndCheckPermission(permissions, 'project', tenantProject, 'read', auth, context),
    ).toBe(true);
  });
});
