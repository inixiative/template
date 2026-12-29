import { describe, expect, it } from 'bun:test';
import {
  authenticatedContextToMembershipOwnerModel,
  authenticatedContextToOwnerColumns,
  authenticatedContextToTenantOwnerModel,
  contextTypeToOwnerModel,
  isMembershipOwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import type { TenantContext } from '@template/ui/store/types/tenant';

type Organization = NonNullable<TenantContext['organization']>;
type Space = NonNullable<TenantContext['space']>;

const organization = { id: 'org-1', name: 'Acme', slug: 'acme' } as Organization;
const space = {
  id: 'space-1',
  organizationId: 'org-1',
  name: 'Support',
  slug: 'support',
} as Space;

describe('authenticatedContextToOwner', () => {
  it('maps owner models and classifies membership owner models', () => {
    expect(authenticatedContextToTenantOwnerModel({ type: 'user' })).toBe('User');
    expect(authenticatedContextToTenantOwnerModel({ type: 'organization', organization })).toBe(
      'Organization',
    );
    expect(authenticatedContextToTenantOwnerModel({ type: 'space', organization, space })).toBe(
      'Space',
    );

    expect(authenticatedContextToMembershipOwnerModel({ type: 'user' })).toBeNull();
    expect(authenticatedContextToMembershipOwnerModel({ type: 'organization', organization })).toBe(
      'OrganizationUser',
    );
    expect(authenticatedContextToMembershipOwnerModel({ type: 'space', organization, space })).toBe(
      'SpaceUser',
    );

    expect(contextTypeToOwnerModel('user')).toBe('User');
    expect(contextTypeToOwnerModel('organization')).toBe('Organization');
    expect(contextTypeToOwnerModel('organization', 'OrganizationUser')).toBe('OrganizationUser');
    expect(contextTypeToOwnerModel('space')).toBe('Space');
    expect(contextTypeToOwnerModel('space', 'SpaceUser')).toBe('SpaceUser');

    expect(isMembershipOwnerModel('OrganizationUser')).toBe(true);
    expect(isMembershipOwnerModel('SpaceUser')).toBe(true);
    expect(isMembershipOwnerModel('Organization')).toBe(false);
    expect(isMembershipOwnerModel('Space')).toBe(false);
    expect(isMembershipOwnerModel('User')).toBe(false);
    expect(isMembershipOwnerModel(undefined)).toBe(false);
  });

  it('builds owner columns for all five tenant and member owner models and rejects mismatches', () => {
    expect(authenticatedContextToOwnerColumns({ type: 'user' }, 'user-1')).toEqual({
      ownerModel: 'User',
      userId: 'user-1',
      organizationId: null,
      spaceId: null,
    });

    expect(
      authenticatedContextToOwnerColumns({ type: 'organization', organization }, 'user-1'),
    ).toEqual({
      ownerModel: 'Organization',
      userId: null,
      organizationId: 'org-1',
      spaceId: null,
    });

    expect(
      authenticatedContextToOwnerColumns(
        { type: 'organization', organization },
        'user-1',
        'OrganizationUser',
      ),
    ).toEqual({
      ownerModel: 'OrganizationUser',
      userId: 'user-1',
      organizationId: 'org-1',
      spaceId: null,
    });

    expect(
      authenticatedContextToOwnerColumns({ type: 'space', organization, space }, 'user-1'),
    ).toEqual({
      ownerModel: 'Space',
      userId: null,
      organizationId: 'org-1',
      spaceId: 'space-1',
    });

    expect(
      authenticatedContextToOwnerColumns(
        { type: 'space', organization, space },
        'user-1',
        'SpaceUser',
      ),
    ).toEqual({
      ownerModel: 'SpaceUser',
      userId: 'user-1',
      organizationId: 'org-1',
      spaceId: 'space-1',
    });

    expect(() =>
      authenticatedContextToOwnerColumns({ type: 'user' }, 'user-1', 'OrganizationUser'),
    ).toThrow("Owner model 'OrganizationUser' is not valid for tenant context 'user'");
    expect(() =>
      authenticatedContextToOwnerColumns(
        { type: 'organization', organization },
        'user-1',
        'SpaceUser',
      ),
    ).toThrow("Owner model 'SpaceUser' is not valid for tenant context 'organization'");
    expect(() =>
      authenticatedContextToOwnerColumns(
        { type: 'space', organization, space },
        'user-1',
        'Organization',
      ),
    ).toThrow("Owner model 'Organization' is not valid for tenant context 'space'");
  });
});
