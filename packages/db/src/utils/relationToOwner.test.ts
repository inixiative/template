import { describe, expect, it } from 'bun:test';
import { relationToOwnerOrThrow } from '@template/db/utils/relationToOwner';

describe('relationToOwnerOrThrow', () => {
  it('resolves non-ownerModel polymorphic axes uniquely for ArtifactPermission grantees', () => {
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

  it('resolves canonical ownerModel relations and plain non-polymorphic relations', () => {
    expect(relationToOwnerOrThrow('Contact', 'Organization')).toEqual({
      relation: 'organization',
      axisField: 'ownerModel',
    });
    expect(relationToOwnerOrThrow('AuthProvider', 'Organization')).toEqual({
      relation: 'organization',
    });
  });

  it('rejects ambiguous multi-relation pairs and unrelated pairs', () => {
    expect(() => relationToOwnerOrThrow('Inquiry', 'Organization')).toThrow('so none is its owner');
    expect(() => relationToOwnerOrThrow('Entitlement', 'OrganizationUser')).toThrow(
      'so none is its owner',
    );
    expect(() => relationToOwnerOrThrow('Flow', 'Organization')).toThrow('so none is its owner');
  });
});
