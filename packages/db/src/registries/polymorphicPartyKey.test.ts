import { describe, expect, it } from 'bun:test';
import { polymorphicAxis, polymorphicPartyKey } from '@template/db/registries/falsePolymorphism';

describe('polymorphicPartyKey', () => {
  it('builds named column:value keys for unprefixed ownerModel axes across models and special owners', () => {
    const emailOwnerAxis = polymorphicAxis('EmailTemplate', 'ownerModel');
    expect(
      polymorphicPartyKey(emailOwnerAxis, {
        ownerModel: 'Organization',
        organizationId: 'o1',
      }),
    ).toBe('owner:Organization:organizationId:o1');
    expect(
      polymorphicPartyKey(emailOwnerAxis, {
        ownerModel: 'Space',
        organizationId: 'o1',
        spaceId: 's1',
      }),
    ).toBe('owner:Space:organizationId:o1:spaceId:s1');
    expect(
      polymorphicPartyKey(emailOwnerAxis, {
        ownerModel: 'User',
        userId: 'u1',
      }),
    ).toBe('owner:User:userId:u1');
    expect(
      polymorphicPartyKey(emailOwnerAxis, {
        ownerModel: 'default',
      }),
    ).toBe('owner:default');

    const integrationOwnerAxis = polymorphicAxis('Integration', 'ownerModel');
    expect(
      polymorphicPartyKey(integrationOwnerAxis, {
        ownerModel: 'OrganizationUser',
        organizationId: 'o1',
        userId: 'u1',
      }),
    ).toBe('owner:OrganizationUser:organizationId:o1:userId:u1');
    expect(
      polymorphicPartyKey(integrationOwnerAxis, {
        ownerModel: 'SpaceUser',
        organizationId: 'o1',
        spaceId: 's1',
        userId: 'u1',
      }),
    ).toBe('owner:SpaceUser:organizationId:o1:spaceId:s1:userId:u1');
  });

  it('builds named column:value keys for prefixed non-owner parties and returns null for nullable empty discriminators', () => {
    const targetAxis = polymorphicAxis('ResourceBinding', 'targetModel');
    expect(polymorphicPartyKey(targetAxis, { targetModel: null })).toBeNull();
    expect(polymorphicPartyKey(targetAxis, {})).toBeNull();
    expect(
      polymorphicPartyKey(targetAxis, {
        targetModel: 'Space',
        targetOrganizationId: 'o1',
        targetSpaceId: 's1',
      }),
    ).toBe('target:Space:targetOrganizationId:o1:targetSpaceId:s1');
    expect(
      polymorphicPartyKey(targetAxis, {
        targetModel: 'SpaceUser',
        targetOrganizationId: 'o1',
        targetSpaceId: 's1',
        targetUserId: 'u1',
      }),
    ).toBe('target:SpaceUser:targetOrganizationId:o1:targetSpaceId:s1:targetUserId:u1');

    const communicationOwnerAxis = polymorphicAxis('CommunicationLog', 'ownerModel');
    expect(
      polymorphicPartyKey(communicationOwnerAxis, {
        ownerModel: 'Space',
        organizationId: 'o1',
        spaceId: 's1',
      }),
    ).toBe('owner:Space:organizationId:o1:spaceId:s1');
    expect(polymorphicPartyKey(communicationOwnerAxis, { ownerModel: 'platform' })).toBe(
      'owner:platform',
    );

    const sourceAxis = polymorphicAxis('Inquiry', 'sourceModel');
    expect(
      polymorphicPartyKey(sourceAxis, {
        sourceModel: 'OrganizationUser',
        sourceOrganizationId: 'o1',
        sourceUserId: 'u1',
      }),
    ).toBe('source:OrganizationUser:sourceOrganizationId:o1:sourceUserId:u1');
  });

  it('throws on missing non-nullable discriminator or unregistered discriminator value', () => {
    const emailOwnerAxis = polymorphicAxis('EmailTemplate', 'ownerModel');
    expect(() => polymorphicPartyKey(emailOwnerAxis, {})).toThrow(
      'Missing polymorphic discriminator ownerModel',
    );
    expect(() => polymorphicPartyKey(emailOwnerAxis, { ownerModel: null })).toThrow(
      'Missing polymorphic discriminator ownerModel',
    );
    expect(() => polymorphicPartyKey(emailOwnerAxis, { ownerModel: 'Unknown' })).toThrow(
      "Unknown polymorphic discriminator value 'Unknown' for ownerModel",
    );
    expect(() => polymorphicPartyKey(emailOwnerAxis, { ownerModel: 'toString' })).toThrow(
      "Unknown polymorphic discriminator value 'toString' for ownerModel",
    );
    expect(() => polymorphicPartyKey(emailOwnerAxis, { ownerModel: 123 })).toThrow(
      "Unknown polymorphic discriminator value '123' for ownerModel",
    );
  });

  it('throws when any required polymorphic FK column is missing, empty, whitespace, or non-string', () => {
    const emailOwnerAxis = polymorphicAxis('EmailTemplate', 'ownerModel');
    expect(() => polymorphicPartyKey(emailOwnerAxis, { ownerModel: 'Organization' })).toThrow(
      'Missing required polymorphic column organizationId for ownerModel=Organization',
    );
    expect(() =>
      polymorphicPartyKey(emailOwnerAxis, { ownerModel: 'Organization', organizationId: null }),
    ).toThrow('Missing required polymorphic column organizationId for ownerModel=Organization');
    expect(() =>
      polymorphicPartyKey(emailOwnerAxis, { ownerModel: 'Organization', organizationId: '' }),
    ).toThrow('Missing required polymorphic column organizationId for ownerModel=Organization');
    expect(() =>
      polymorphicPartyKey(emailOwnerAxis, { ownerModel: 'Organization', organizationId: '   ' }),
    ).toThrow('Missing required polymorphic column organizationId for ownerModel=Organization');
    expect(() =>
      polymorphicPartyKey(emailOwnerAxis, { ownerModel: 'Organization', organizationId: 42 }),
    ).toThrow('Missing required polymorphic column organizationId for ownerModel=Organization');
    expect(() =>
      polymorphicPartyKey(emailOwnerAxis, {
        ownerModel: 'Space',
        organizationId: 'o1',
      }),
    ).toThrow('Missing required polymorphic column spaceId for ownerModel=Space');
    expect(() =>
      polymorphicPartyKey(emailOwnerAxis, {
        ownerModel: 'SpaceUser',
        organizationId: 'o1',
        spaceId: 's1',
        userId: '',
      }),
    ).toThrow('Missing required polymorphic column userId for ownerModel=SpaceUser');
  });
});
