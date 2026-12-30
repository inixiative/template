import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  ownerOperationTarget,
  ownerOperationTargetFor,
} from '@template/ui/lib/ownerOperationTarget';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';

type User = NonNullable<ReturnType<typeof useAppStore.getState>['auth']['user']>;
type Organization = NonNullable<TenantContext['organization']>;
type Space = NonNullable<TenantContext['space']>;
type OrganizationUsersMap = NonNullable<
  ReturnType<typeof useAppStore.getState>['auth']['organizationUsers']
>;
type SpaceUsersMap = NonNullable<ReturnType<typeof useAppStore.getState>['auth']['spaceUsers']>;

const user = { id: 'user-1', email: 'a@example.com' } as User;
const organization = { id: 'org-1', name: 'Acme', slug: 'acme' } as Organization;
const space = {
  id: 'space-1',
  organizationId: 'org-1',
  name: 'Support',
  slug: 'support',
} as Space;

describe('ownerOperationTarget', () => {
  const initialAuth = useAppStore.getState().auth;

  beforeEach(() => {
    useAppStore.setState((state) => ({
      ...state,
      auth: {
        ...state.auth,
        user,
        organizationUsers: {
          'org-1': { id: 'org-user-1', organizationId: 'org-1', userId: 'user-1' },
        } as unknown as OrganizationUsersMap,
        spaceUsers: {
          'space-1': { id: 'space-user-1', spaceId: 'space-1', userId: 'user-1' },
        } as unknown as SpaceUsersMap,
      },
    }));
  });

  afterEach(() => {
    useAppStore.setState((state) => ({ ...state, auth: initialAuth }));
  });

  it('resolves user context without a path', () => {
    expect(ownerOperationTarget({ type: 'user' })).toEqual({ module: 'me', ownerModel: 'User' });
    expect(ownerOperationTarget({ type: 'user' }, 'User')).toEqual({
      module: 'me',
      ownerModel: 'User',
    });
  });

  it('resolves organization and OrganizationUser targets', () => {
    const context: TenantContext = { type: 'organization', organization };
    expect(ownerOperationTarget(context)).toEqual({
      module: 'organization',
      ownerModel: 'Organization',
      path: { id: 'org-1' },
    });
    expect(ownerOperationTarget(context, 'OrganizationUser')).toEqual({
      module: 'organizationUser',
      ownerModel: 'OrganizationUser',
      path: { id: 'org-user-1' },
    });
  });

  it('resolves space and SpaceUser targets', () => {
    const context: TenantContext = { type: 'space', organization, space };
    expect(ownerOperationTarget(context)).toEqual({
      module: 'space',
      ownerModel: 'Space',
      path: { id: 'space-1' },
    });
    expect(ownerOperationTarget(context, 'SpaceUser')).toEqual({
      module: 'spaceUser',
      ownerModel: 'SpaceUser',
      path: { id: 'space-user-1' },
    });
  });

  it('throws on public, unscoped, or incomplete tenant contexts', () => {
    expect(() => ownerOperationTarget({ type: 'public' })).toThrow(
      'No scope registered for context: public',
    );
    expect(() => ownerOperationTarget({ type: 'unscoped' })).toThrow(
      'No scope registered for context: unscoped',
    );
    expect(() => ownerOperationTarget({ type: 'organization' } as TenantContext)).toThrow(
      'No scope registered for context: organization',
    );
    expect(() => ownerOperationTarget({ type: 'space' } as TenantContext)).toThrow(
      'No scope registered for context: space',
    );

    useAppStore.setState((state) => ({ ...state, auth: { ...state.auth, user: null } }));
    expect(() => ownerOperationTarget({ type: 'user' })).toThrow(
      'No scope registered for context: user',
    );
  });

  it('throws on mismatched owner models or missing memberships', () => {
    expect(() => ownerOperationTarget({ type: 'user' }, 'Organization')).toThrow(
      "Owner model 'Organization' is not valid for tenant context 'user'",
    );
    expect(() => ownerOperationTarget({ type: 'organization', organization }, 'SpaceUser')).toThrow(
      "Owner model 'SpaceUser' is not valid for tenant context 'organization'",
    );

    useAppStore.setState((state) => ({
      ...state,
      auth: { ...state.auth, organizationUsers: null, spaceUsers: null },
    }));
    expect(() =>
      ownerOperationTarget({ type: 'organization', organization }, 'OrganizationUser'),
    ).toThrow('You are not a member of organization org-1');
    expect(() => ownerOperationTarget({ type: 'space', organization, space }, 'SpaceUser')).toThrow(
      'You are not a member of space space-1',
    );
  });
});

describe('ownerOperationTargetFor', () => {
  it('resolves explicit owner models to their SDK modules and paths', () => {
    expect(ownerOperationTargetFor('User')).toEqual({ module: 'me', ownerModel: 'User' });
    expect(ownerOperationTargetFor('Organization', 'org-1')).toEqual({
      module: 'organization',
      ownerModel: 'Organization',
      path: { id: 'org-1' },
    });
    expect(ownerOperationTargetFor('OrganizationUser', 'org-user-1')).toEqual({
      module: 'organizationUser',
      ownerModel: 'OrganizationUser',
      path: { id: 'org-user-1' },
    });
    expect(ownerOperationTargetFor('Space', 'space-1')).toEqual({
      module: 'space',
      ownerModel: 'Space',
      path: { id: 'space-1' },
    });
    expect(ownerOperationTargetFor('SpaceUser', 'space-user-1')).toEqual({
      module: 'spaceUser',
      ownerModel: 'SpaceUser',
      path: { id: 'space-user-1' },
    });
  });
});
