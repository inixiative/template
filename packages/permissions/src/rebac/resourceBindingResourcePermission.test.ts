import { describe, expect, it } from 'bun:test';
import type { HydratedRecord } from '@template/db';
import { Role } from '@template/db/generated/client/enums';
import { applyPermissions, createPermissions, type Permix } from '@template/permissions/client';
import { check } from '@template/permissions/rebac/check';
import { permissionsOfUser } from '@template/permissions/roles/permissionsOfUser';

const userPermix = async (
  userId: string,
  memberships?: {
    organizations?: { id: string; role: Role }[];
    spaces?: { id: string; organizationId: string; role: Role }[];
  },
): Promise<Permix> => {
  const permix = createPermissions();
  await applyPermissions(
    permix,
    permissionsOfUser(
      userId,
      (memberships?.organizations ?? []).map((organization) => ({
        organizationId: organization.id,
        userId,
        role: organization.role,
      })),
      (memberships?.spaces ?? []).map((space) => ({
        organizationId: space.organizationId,
        spaceId: space.id,
        userId,
        role: space.role,
      })),
    ),
  );
  return permix;
};

const anonPermix = (): Permix => createPermissions();

describe('db:ResourceBinding ReBAC rules', () => {
  it('allows anonymous read for public readAccess and denies private bindings', () => {
    const publicLogo = {
      id: 'rb-1',
      ownerModel: 'Organization',
      sourceModel: 'url',
      organizationId: 'org-1',
      organization: { id: 'org-1' },
      targetModel: 'Organization',
      targetOrganizationId: 'org-1',
      targetOrganization: { id: 'org-1' },
      bindingType: 'logo',
      readAccess: 'public',
    } as unknown as HydratedRecord;

    const privateLogo = {
      ...publicLogo,
      id: 'rb-private-logo',
      readAccess: 'private',
    } as unknown as HydratedRecord;

    const targetlessBinding = {
      id: 'rb-2',
      ownerModel: 'Organization',
      sourceModel: 'url',
      organizationId: 'org-1',
      organization: { id: 'org-1' },
      targetModel: null,
      bindingType: null,
      readAccess: 'private',
    } as unknown as HydratedRecord;

    const anon = anonPermix();
    expect(check(anon, 'resourceBinding', publicLogo, 'read')).toBe(true);
    expect(check(anon, 'resourceBinding', publicLogo, 'manage')).toBe(false);
    expect(check(anon, 'resourceBinding', privateLogo, 'read')).toBe(false);
    expect(check(anon, 'resourceBinding', targetlessBinding, 'read')).toBe(false);
    expect(check(anon, 'resourceBinding', targetlessBinding, 'delete')).toBe(false);
  });

  it('gates User bindings on operate/manage for writes and read for read', async () => {
    const binding = {
      id: 'rb-user',
      ownerModel: 'User',
      sourceModel: 'url',
      userId: 'user-1',
      user: { id: 'user-1' },
      targetModel: null,
      bindingType: null,
    } as unknown as HydratedRecord;

    const self = await userPermix('user-1');
    const other = await userPermix('user-2');

    expect(check(self, 'resourceBinding', binding, 'create')).toBe(true);
    expect(check(self, 'resourceBinding', binding, 'manage')).toBe(true);
    expect(check(self, 'resourceBinding', binding, 'delete')).toBe(true);
    expect(check(self, 'resourceBinding', binding, 'read')).toBe(true);

    expect(check(other, 'resourceBinding', binding, 'read')).toBe(false);
    expect(check(other, 'resourceBinding', binding, 'manage')).toBe(false);
  });

  it('gates Organization, Space, OrganizationUser, and SpaceUser bindings on 5-way owner rules', async () => {
    const organizationBinding = {
      id: 'rb-organization',
      ownerModel: 'Organization',
      sourceModel: 'url',
      organizationId: 'org-1',
      organization: { id: 'org-1' },
      targetModel: null,
      bindingType: null,
    } as unknown as HydratedRecord;

    const spaceBinding = {
      id: 'rb-space',
      ownerModel: 'Space',
      sourceModel: 'url',
      organizationId: 'org-1',
      spaceId: 'space-1',
      space: { id: 'space-1', organizationId: 'org-1', organization: { id: 'org-1' } },
      targetModel: null,
      bindingType: null,
    } as unknown as HydratedRecord;

    const organizationUserBinding = {
      id: 'rb-organization-user',
      ownerModel: 'OrganizationUser',
      sourceModel: 'url',
      organizationId: 'org-1',
      userId: 'u-member',
      organization: { id: 'org-1' },
      organizationUser: {
        organizationId: 'org-1',
        userId: 'u-member',
        organization: { id: 'org-1' },
        user: { id: 'u-member' },
      },
      targetModel: null,
      bindingType: null,
    } as unknown as HydratedRecord;

    const organizationOwner = await userPermix('u-owner', {
      organizations: [{ id: 'org-1', role: Role.owner }],
    });
    const organizationAdmin = await userPermix('u-admin', {
      organizations: [{ id: 'org-1', role: Role.admin }],
    });
    const organizationMember = await userPermix('u-member', {
      organizations: [{ id: 'org-1', role: Role.member }],
    });
    const spaceAdmin = await userPermix('u-space-admin', {
      spaces: [{ id: 'space-1', organizationId: 'org-1', role: Role.admin }],
    });
    const spaceMember = await userPermix('u-space-member', {
      spaces: [{ id: 'space-1', organizationId: 'org-1', role: Role.member }],
    });

    expect(check(organizationAdmin, 'resourceBinding', organizationBinding, 'manage')).toBe(true);
    expect(check(organizationMember, 'resourceBinding', organizationBinding, 'read')).toBe(true);
    expect(check(organizationMember, 'resourceBinding', organizationBinding, 'manage')).toBe(false);

    expect(check(organizationOwner, 'resourceBinding', spaceBinding, 'manage')).toBe(true);
    expect(check(spaceAdmin, 'resourceBinding', spaceBinding, 'manage')).toBe(true);
    expect(check(spaceMember, 'resourceBinding', spaceBinding, 'read')).toBe(true);
    expect(check(spaceMember, 'resourceBinding', spaceBinding, 'manage')).toBe(false);

    // OrganizationUser: member operates/manages/reads; organization owner has break-glass read/delete; organization admin cannot read private seat binding
    expect(check(organizationMember, 'resourceBinding', organizationUserBinding, 'create')).toBe(
      true,
    );
    expect(check(organizationMember, 'resourceBinding', organizationUserBinding, 'manage')).toBe(
      true,
    );
    expect(check(organizationMember, 'resourceBinding', organizationUserBinding, 'read')).toBe(
      true,
    );
    expect(check(organizationOwner, 'resourceBinding', organizationUserBinding, 'read')).toBe(true);
    expect(check(organizationOwner, 'resourceBinding', organizationUserBinding, 'delete')).toBe(
      true,
    );
    expect(check(organizationOwner, 'resourceBinding', organizationUserBinding, 'manage')).toBe(
      false,
    );
    expect(check(organizationAdmin, 'resourceBinding', organizationUserBinding, 'read')).toBe(
      false,
    );
  });

  it('requires permission on every target kind and read on sourceArtifact', async () => {
    const organizationOwner = await userPermix('u-owner', {
      organizations: [{ id: 'org-1', role: Role.owner }],
    });
    const organizationAdmin = await userPermix('u-admin', {
      organizations: [{ id: 'org-1', role: Role.admin }],
    });
    const organizationMember = await userPermix('u-member', {
      organizations: [{ id: 'org-1', role: Role.member }],
    });

    const orgBindingOnSpace = {
      id: 'rb-org-space',
      ownerModel: 'Organization',
      sourceModel: 'url',
      organizationId: 'org-1',
      organization: { id: 'org-1' },
      targetModel: 'Space',
      targetOrganizationId: 'org-1',
      targetSpaceId: 'space-1',
      targetSpace: { id: 'space-1', organizationId: 'org-1', organization: { id: 'org-1' } },
      bindingType: 'logo',
    } as unknown as HydratedRecord;

    expect(check(organizationOwner, 'resourceBinding', orgBindingOnSpace, 'create')).toBe(true);
    expect(check(organizationOwner, 'resourceBinding', orgBindingOnSpace, 'manage')).toBe(true);
    expect(check(organizationOwner, 'resourceBinding', orgBindingOnSpace, 'delete')).toBe(true);
    expect(check(organizationAdmin, 'resourceBinding', orgBindingOnSpace, 'create')).toBe(false);
    expect(check(organizationAdmin, 'resourceBinding', orgBindingOnSpace, 'manage')).toBe(false);
    expect(check(organizationAdmin, 'resourceBinding', orgBindingOnSpace, 'delete')).toBe(false);

    const crossOrgTarget = {
      id: 'rb-cross-org',
      ownerModel: 'Organization',
      sourceModel: 'url',
      organizationId: 'org-1',
      organization: { id: 'org-1' },
      targetModel: 'Organization',
      targetOrganizationId: 'org-2',
      targetOrganization: { id: 'org-2' },
      bindingType: 'logo',
    } as unknown as HydratedRecord;
    expect(check(organizationOwner, 'resourceBinding', crossOrgTarget, 'create')).toBe(false);

    const memberAvatar = {
      id: 'rb-member-avatar',
      ownerModel: 'OrganizationUser',
      sourceModel: 'url',
      organizationId: 'org-1',
      userId: 'u-member',
      organization: { id: 'org-1' },
      organizationUser: {
        organizationId: 'org-1',
        userId: 'u-member',
        organization: { id: 'org-1' },
        user: { id: 'u-member' },
      },
      targetModel: 'OrganizationUser',
      targetOrganizationId: 'org-1',
      targetUserId: 'u-member',
      targetOrganizationUser: {
        organizationId: 'org-1',
        userId: 'u-member',
        organization: { id: 'org-1' },
        user: { id: 'u-member' },
      },
      bindingType: 'avatar',
    } as unknown as HydratedRecord;
    expect(check(organizationMember, 'resourceBinding', memberAvatar, 'create')).toBe(true);
    expect(check(organizationMember, 'resourceBinding', memberAvatar, 'manage')).toBe(true);
    expect(check(organizationMember, 'resourceBinding', memberAvatar, 'delete')).toBe(true);
    expect(check(organizationOwner, 'resourceBinding', memberAvatar, 'manage')).toBe(false);
    expect(check(organizationOwner, 'resourceBinding', memberAvatar, 'delete')).toBe(true);
    expect(check(organizationAdmin, 'resourceBinding', memberAvatar, 'delete')).toBe(false);

    const artifactBinding = {
      id: 'rb-artifact',
      ownerModel: 'Organization',
      sourceModel: 'Artifact',
      sourceArtifactId: 'art-1',
      sourceArtifact: {
        id: 'art-1',
        ownerModel: 'User',
        userId: 'u-admin',
        user: { id: 'u-admin' },
        effectiveReadAccess: 'private',
        artifactEffectivePermissions: [],
      },
      organizationId: 'org-1',
      organization: { id: 'org-1' },
      targetModel: null,
      bindingType: null,
    } as unknown as HydratedRecord;
    expect(check(organizationAdmin, 'resourceBinding', artifactBinding, 'create')).toBe(true);
    expect(check(organizationOwner, 'resourceBinding', artifactBinding, 'create')).toBe(false);
  });

  it('gates private targeted bindings on target read and private targetless bindings on owner read', async () => {
    const organizationAdmin = await userPermix('u-admin', {
      organizations: [{ id: 'org-1', role: Role.admin }],
    });
    const organizationMember = await userPermix('u-member', {
      organizations: [{ id: 'org-1', role: Role.member }],
    });
    const coworker = await userPermix('u-coworker', {
      organizations: [{ id: 'org-1', role: Role.viewer }],
    });
    const spaceViewer = await userPermix('u-space-viewer', {
      spaces: [{ id: 'space-1', organizationId: 'org-1', role: Role.viewer }],
    });
    const stranger = await userPermix('u-stranger');

    const privateOrgSpaceBanner = {
      id: 'rb-private-space-banner',
      ownerModel: 'Organization',
      sourceModel: 'url',
      organizationId: 'org-1',
      organization: { id: 'org-1' },
      targetModel: 'Space',
      targetOrganizationId: 'org-1',
      targetSpaceId: 'space-1',
      targetSpace: { id: 'space-1', organizationId: 'org-1', organization: { id: 'org-1' } },
      bindingType: 'banner',
      readAccess: 'private',
    } as unknown as HydratedRecord;

    expect(check(spaceViewer, 'resourceBinding', privateOrgSpaceBanner, 'read')).toBe(true);
    expect(check(organizationAdmin, 'resourceBinding', privateOrgSpaceBanner, 'read')).toBe(false);
    expect(check(stranger, 'resourceBinding', privateOrgSpaceBanner, 'read')).toBe(false);

    const privateWorkAvatar = {
      id: 'rb-private-avatar',
      ownerModel: 'OrganizationUser',
      sourceModel: 'url',
      organizationId: 'org-1',
      userId: 'u-member',
      organization: { id: 'org-1' },
      organizationUser: {
        organizationId: 'org-1',
        userId: 'u-member',
        organization: { id: 'org-1' },
        user: { id: 'u-member' },
      },
      targetModel: 'OrganizationUser',
      targetOrganizationId: 'org-1',
      targetUserId: 'u-member',
      targetOrganizationUser: {
        organizationId: 'org-1',
        userId: 'u-member',
        organization: { id: 'org-1' },
        user: { id: 'u-member' },
      },
      bindingType: 'avatar',
      readAccess: 'private',
    } as unknown as HydratedRecord;

    expect(check(organizationMember, 'resourceBinding', privateWorkAvatar, 'read')).toBe(true);
    expect(check(coworker, 'resourceBinding', privateWorkAvatar, 'read')).toBe(true);
    expect(check(stranger, 'resourceBinding', privateWorkAvatar, 'read')).toBe(false);
    expect(check(anonPermix(), 'resourceBinding', privateWorkAvatar, 'read')).toBe(false);
  });
});
