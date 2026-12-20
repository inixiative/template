import { describe, expect, it } from 'bun:test';
import type { HydratedRecord } from '@template/db';
import { Role } from '@template/db/generated/client/enums';
import { applyPermissions, createPermissions, type Permix } from '@template/permissions/client';
import { check } from '@template/permissions/rebac/check';
import { permissionsOfUser } from '@template/permissions/roles/permissionsOfUser';

const userPermix = (
  userId: string,
  memberships?: {
    organizations?: { id: string; role: Role }[];
    spaces?: { id: string; organizationId: string; role: Role }[];
  },
): Permix => {
  const permix = createPermissions();
  applyPermissions(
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
  it('allows anonymous read for public binding types and denies targetless bindings', () => {
    const publicLogo = {
      id: 'rb-1',
      ownerModel: 'Organization',
      organizationId: 'org-1',
      organization: { id: 'org-1' },
      targetModel: 'Organization',
      targetOrganizationId: 'org-1',
      bindingType: 'logo',
    } as unknown as HydratedRecord;

    const targetlessBinding = {
      id: 'rb-2',
      ownerModel: 'Organization',
      organizationId: 'org-1',
      organization: { id: 'org-1' },
      targetModel: null,
      bindingType: null,
    } as unknown as HydratedRecord;

    const anon = anonPermix();
    expect(check(anon, 'resourceBinding', publicLogo, 'read')).toBe(true);
    expect(check(anon, 'resourceBinding', publicLogo, 'manage')).toBe(false);
    expect(check(anon, 'resourceBinding', targetlessBinding, 'read')).toBe(false);
    expect(check(anon, 'resourceBinding', targetlessBinding, 'delete')).toBe(false);
  });

  it('gates User bindings on operate/manage for writes and read for read', () => {
    const binding = {
      id: 'rb-user',
      ownerModel: 'User',
      userId: 'user-1',
      user: { id: 'user-1' },
      targetModel: null,
      bindingType: null,
    } as unknown as HydratedRecord;

    const self = userPermix('user-1');
    const other = userPermix('user-2');

    expect(check(self, 'resourceBinding', binding, 'create')).toBe(true);
    expect(check(self, 'resourceBinding', binding, 'manage')).toBe(true);
    expect(check(self, 'resourceBinding', binding, 'delete')).toBe(true);
    expect(check(self, 'resourceBinding', binding, 'read')).toBe(true);

    expect(check(other, 'resourceBinding', binding, 'read')).toBe(false);
    expect(check(other, 'resourceBinding', binding, 'manage')).toBe(false);
  });

  it('gates Organization, Space, OrganizationUser, and SpaceUser bindings on 5-way owner rules', () => {
    const organizationBinding = {
      id: 'rb-organization',
      ownerModel: 'Organization',
      organizationId: 'org-1',
      organization: { id: 'org-1' },
      targetModel: null,
      bindingType: null,
    } as unknown as HydratedRecord;

    const spaceBinding = {
      id: 'rb-space',
      ownerModel: 'Space',
      organizationId: 'org-1',
      spaceId: 'space-1',
      space: { id: 'space-1', organizationId: 'org-1', organization: { id: 'org-1' } },
      targetModel: null,
      bindingType: null,
    } as unknown as HydratedRecord;

    const organizationUserBinding = {
      id: 'rb-organization-user',
      ownerModel: 'OrganizationUser',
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

    const organizationOwner = userPermix('u-owner', {
      organizations: [{ id: 'org-1', role: Role.owner }],
    });
    const organizationAdmin = userPermix('u-admin', {
      organizations: [{ id: 'org-1', role: Role.admin }],
    });
    const organizationMember = userPermix('u-member', {
      organizations: [{ id: 'org-1', role: Role.member }],
    });
    const spaceAdmin = userPermix('u-space-admin', {
      spaces: [{ id: 'space-1', organizationId: 'org-1', role: Role.admin }],
    });
    const spaceMember = userPermix('u-space-member', {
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
});
