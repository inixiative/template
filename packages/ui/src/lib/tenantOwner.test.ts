import { describe, expect, it } from 'bun:test';
import {
  hasAuthenticatedContext,
  isOwnedBy,
  ownerForTenantContext,
  tenantOwnerScopeKey,
} from '@template/ui/lib/tenantOwner';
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

describe('tenantOwner', () => {
  it('detects populated authenticated contexts', () => {
    expect(hasAuthenticatedContext({ type: 'public' }, 'user-1')).toBe(false);
    expect(hasAuthenticatedContext({ type: 'user' }, null)).toBe(false);
    expect(hasAuthenticatedContext({ type: 'user' }, 'user-1')).toBe(true);
    expect(hasAuthenticatedContext({ type: 'organization' }, 'user-1')).toBe(false);
    expect(hasAuthenticatedContext({ type: 'organization', organization }, 'user-1')).toBe(true);
    expect(hasAuthenticatedContext({ type: 'space', organization }, 'user-1')).toBe(false);
    expect(hasAuthenticatedContext({ type: 'space', organization, space }, 'user-1')).toBe(true);
  });

  it('builds owner keys for all five tenant and member owner models', () => {
    expect(ownerForTenantContext({ type: 'user' }, 'user-1')).toEqual({
      ownerModel: 'User',
      userId: 'user-1',
      organizationId: null,
      spaceId: null,
    });

    expect(ownerForTenantContext({ type: 'organization', organization }, 'user-1')).toEqual({
      ownerModel: 'Organization',
      userId: null,
      organizationId: 'org-1',
      spaceId: null,
    });

    expect(
      ownerForTenantContext({ type: 'organization', organization }, 'user-1', {
        ownedByMyMembership: true,
      }),
    ).toEqual({
      ownerModel: 'OrganizationUser',
      userId: 'user-1',
      organizationId: 'org-1',
      spaceId: null,
    });

    expect(ownerForTenantContext({ type: 'space', organization, space }, 'user-1')).toEqual({
      ownerModel: 'Space',
      userId: null,
      organizationId: 'org-1',
      spaceId: 'space-1',
    });

    expect(
      ownerForTenantContext({ type: 'space', organization, space }, 'user-1', {
        ownedByMyMembership: true,
      }),
    ).toEqual({
      ownerModel: 'SpaceUser',
      userId: 'user-1',
      organizationId: 'org-1',
      spaceId: 'space-1',
    });
  });

  it('matches ownership across ownerModel and all foreign keys', () => {
    const orgOwner = ownerForTenantContext({ type: 'organization', organization }, 'user-1');
    expect(isOwnedBy({ ownerModel: 'Organization', organizationId: 'org-1' }, orgOwner)).toBe(true);
    expect(isOwnedBy({ ownerModel: 'Organization', organizationId: 'org-2' }, orgOwner)).toBe(
      false,
    );
    expect(
      isOwnedBy(
        { ownerModel: 'default', organizationId: null, spaceId: null, userId: null },
        orgOwner,
      ),
    ).toBe(false);

    const spaceMemberOwner = ownerForTenantContext(
      { type: 'space', organization, space },
      'user-1',
      {
        ownedByMyMembership: true,
      },
    );
    expect(
      isOwnedBy(
        {
          ownerModel: 'SpaceUser',
          organizationId: 'org-1',
          spaceId: 'space-1',
          userId: 'user-1',
        },
        spaceMemberOwner,
      ),
    ).toBe(true);
    expect(
      isOwnedBy(
        {
          ownerModel: 'SpaceUser',
          organizationId: 'org-1',
          spaceId: 'space-1',
          userId: 'user-2',
        },
        spaceMemberOwner,
      ),
    ).toBe(false);
  });

  it('produces distinct scope keys across users, tenants, and member ownership', () => {
    expect(tenantOwnerScopeKey({ type: 'user' }, 'user-1')).not.toBe(
      tenantOwnerScopeKey({ type: 'user' }, 'user-2'),
    );
    expect(tenantOwnerScopeKey({ type: 'organization', organization }, 'user-1')).not.toBe(
      tenantOwnerScopeKey({ type: 'organization', organization }, 'user-1', {
        ownedByMyMembership: true,
      }),
    );
  });
});
