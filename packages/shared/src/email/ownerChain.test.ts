/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import {
  emailOwnerCascade,
  emailOwnerHasOptionalChildInheritance,
  emailTierRequiresInheritToSpaces,
  parentEmailOwner,
} from '@template/shared/email';

describe('email ownerChain', () => {
  it('resolves both tenant and user inheritance chains down to default', () => {
    expect(emailOwnerCascade('Space')).toEqual(['Space', 'Organization', 'default']);
    expect(emailOwnerCascade('Organization')).toEqual(['Organization', 'default']);
    expect(emailOwnerCascade('SpaceUser')).toEqual([
      'SpaceUser',
      'OrganizationUser',
      'User',
      'default',
    ]);
    expect(emailOwnerCascade('OrganizationUser')).toEqual(['OrganizationUser', 'User', 'default']);
    expect(emailOwnerCascade('User')).toEqual(['User', 'default']);
    expect(parentEmailOwner('default')).toBeNull();
  });

  it('derives optional child inheritance capability from the chain rule', () => {
    expect(emailTierRequiresInheritToSpaces('Organization', 'Space')).toBe(true);
    expect(emailTierRequiresInheritToSpaces('User', 'OrganizationUser')).toBe(false);
    expect(emailOwnerHasOptionalChildInheritance('Organization')).toBe(true);
    expect(emailOwnerHasOptionalChildInheritance('Space')).toBe(false);
    expect(emailOwnerHasOptionalChildInheritance('User')).toBe(false);
  });
});
