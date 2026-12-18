import { describe, expect, it } from 'bun:test';
import type { HydratedRecord } from '@template/db';
import { Role } from '@template/db/generated/client/enums';
import { createPermissions, installPermissions, type Permix } from '@template/permissions/client';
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
  installPermissions(
    permix,
    permissionsOfUser(
      userId,
      (memberships?.organizations ?? []).map((org) => ({
        organizationId: org.id,
        userId,
        role: org.role,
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
  it('allows anonymous read for public binding types and denies non-public types', () => {
    const publicLogo = {
      id: 'rb-1',
      resourceModel: 'Organization',
      resourceOrganizationId: 'org-1',
      resourceOrganization: { id: 'org-1' },
      bindingType: 'logo',
    } as unknown as HydratedRecord;

    const privateTracking = {
      ...publicLogo,
      id: 'rb-2',
      bindingType: 'tracking',
    } as unknown as HydratedRecord;

    const anon = anonPermix();
    expect(check(anon, 'resourceBinding', publicLogo, 'read')).toBe(true);
    expect(check(anon, 'resourceBinding', publicLogo, 'manage')).toBe(false);
    expect(check(anon, 'resourceBinding', privateTracking, 'read')).toBe(false);
    expect(check(anon, 'resourceBinding', privateTracking, 'delete')).toBe(false);
  });

  it('gates User bindings on operate for create/manage/delete and read for read', () => {
    const binding = {
      id: 'rb-user',
      resourceModel: 'User',
      resourceUserId: 'user-1',
      resourceUser: { id: 'user-1' },
      bindingType: 'tracking',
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

  it('gates Organization and Space bindings on manage for writes and read for members', () => {
    const organizationBinding = {
      id: 'rb-organization',
      resourceModel: 'Organization',
      resourceOrganizationId: 'org-1',
      resourceOrganization: { id: 'org-1' },
      bindingType: 'tracking',
    } as unknown as HydratedRecord;

    const spaceBinding = {
      id: 'rb-space',
      resourceModel: 'Space',
      resourceSpaceId: 'space-1',
      resourceSpace: { id: 'space-1', organizationId: 'org-1', organization: { id: 'org-1' } },
      bindingType: 'tracking',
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
  });
});
