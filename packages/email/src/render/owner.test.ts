import { describe, expect, it } from 'bun:test';
import { bindRule, check } from '@inixiative/json-rules';
import {
  emailCascadeBindings,
  emailLensOwnerOf,
  ownerCascadeBindCondition,
} from '@template/email/render/owner';

describe('emailLensOwnerOf — the provider whose tags and segments a row sees', () => {
  it('tenant tiers scope to the tenant, user tiers to the user, platform tiers to nobody', () => {
    expect(emailLensOwnerOf({ ownerModel: 'Organization', organizationId: 'o' })).toEqual({
      ownerModel: 'Organization',
      ownerId: 'o',
    });
    expect(emailLensOwnerOf({ ownerModel: 'Space', spaceId: 's', organizationId: 'o' })).toEqual({
      organizationId: 'o',
      ownerModel: 'Space',
      ownerId: 's',
    });
    expect(emailLensOwnerOf({ ownerModel: 'User', userId: 'u' })).toEqual({
      ownerModel: 'User',
      ownerId: 'u',
    });
    expect(
      emailLensOwnerOf({ ownerModel: 'OrganizationUser', organizationId: 'o', userId: 'u' }),
    ).toEqual({
      ownerModel: 'User',
      ownerId: 'u',
    });
    expect(emailLensOwnerOf({ ownerModel: 'SpaceUser', spaceId: 's', userId: 'u' })).toEqual({
      ownerModel: 'User',
      ownerId: 'u',
    });
    expect(emailLensOwnerOf({ ownerModel: 'default' })).toBeNull();
    expect(emailLensOwnerOf({ ownerModel: 'admin' })).toBeNull();
  });
});

describe('ownerCascadeBindCondition + emailCascadeBindings', () => {
  const rows = {
    defaultRow: { ownerModel: 'default', deletedAt: null },
    adminRow: { ownerModel: 'admin', deletedAt: null },
    deletedDefault: { ownerModel: 'default', deletedAt: new Date() },
    userRow: { ownerModel: 'User', userId: 'u1', deletedAt: null },
    otherUserRow: { ownerModel: 'User', userId: 'u2', deletedAt: null },
    orgInherited: {
      ownerModel: 'Organization',
      organizationId: 'o1',
      inheritToSpaces: true,
      deletedAt: null,
    },
    orgNonInherited: {
      ownerModel: 'Organization',
      organizationId: 'o1',
      inheritToSpaces: false,
      deletedAt: null,
    },
    spaceRow: { ownerModel: 'Space', organizationId: 'o1', spaceId: 's1', deletedAt: null },
    orgUserRow: {
      ownerModel: 'OrganizationUser',
      organizationId: 'o1',
      userId: 'u1',
      deletedAt: null,
    },
    spaceUserRow: {
      ownerModel: 'SpaceUser',
      organizationId: 'o1',
      spaceId: 's1',
      userId: 'u1',
      deletedAt: null,
    },
  };

  const matched = (owner: Parameters<typeof emailCascadeBindings>[0]) => {
    const bound = bindRule(ownerCascadeBindCondition, emailCascadeBindings(owner));
    return Object.entries(rows)
      .filter(([, row]) => check(bound, row) === true)
      .map(([name]) => name);
  };

  it('enforces two-chain isolation and inheritToSpaces across all 5 owned tiers', () => {
    expect(matched({ ownerModel: 'User', userId: 'u1' })).toEqual(['defaultRow', 'userRow']);
    expect(matched({ ownerModel: 'Organization', organizationId: 'o1' })).toEqual([
      'defaultRow',
      'orgInherited',
      'orgNonInherited',
    ]);
    expect(matched({ ownerModel: 'Space', organizationId: 'o1', spaceId: 's1' })).toEqual([
      'defaultRow',
      'orgInherited',
      'spaceRow',
    ]);
    expect(matched({ ownerModel: 'OrganizationUser', organizationId: 'o1', userId: 'u1' })).toEqual(
      ['defaultRow', 'userRow', 'orgUserRow'],
    );
    expect(
      matched({ ownerModel: 'SpaceUser', organizationId: 'o1', spaceId: 's1', userId: 'u1' }),
    ).toEqual(['defaultRow', 'userRow', 'orgUserRow', 'spaceUserRow']);
  });
});
