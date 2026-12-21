import { describe, expect, it } from 'bun:test';
import { relationToOwnerOrThrow } from '@template/db/utils/relationToOwner';

describe('relationToOwnerOrThrow', () => {
  it('finds the grantee relation of an ArtifactPermission for every kind of owner', () => {
    expect(relationToOwnerOrThrow('ArtifactPermission', 'User')).toEqual({
      relation: 'granteeUser',
      axisField: 'granteeModel',
    });
    expect(relationToOwnerOrThrow('ArtifactPermission', 'Organization')).toEqual({
      relation: 'granteeOrganization',
      axisField: 'granteeModel',
    });
    expect(relationToOwnerOrThrow('ArtifactPermission', 'OrganizationUser')).toEqual({
      relation: 'granteeOrganizationUser',
      axisField: 'granteeModel',
    });
    expect(relationToOwnerOrThrow('ArtifactPermission', 'Space')).toEqual({
      relation: 'granteeSpace',
      axisField: 'granteeModel',
    });
    expect(relationToOwnerOrThrow('ArtifactPermission', 'SpaceUser')).toEqual({
      relation: 'granteeSpaceUser',
      axisField: 'granteeModel',
    });
  });

  it('finds an owner relation, polymorphic or plain', () => {
    expect(relationToOwnerOrThrow('Contact', 'Organization')).toEqual({
      relation: 'organization',
      axisField: 'ownerModel',
    });
    expect(relationToOwnerOrThrow('AuthProvider', 'Organization')).toEqual({
      relation: 'organization',
    });
  });

  it('refuses a pair with several relations and none on the owner axis, and a pair with none', () => {
    expect(() => relationToOwnerOrThrow('Inquiry', 'Organization')).toThrow('so none is its owner');
    expect(() => relationToOwnerOrThrow('Entitlement', 'OrganizationUser')).toThrow(
      'so none is its owner',
    );
    expect(() => relationToOwnerOrThrow('Flow', 'Organization')).toThrow('so none is its owner');
  });
});
