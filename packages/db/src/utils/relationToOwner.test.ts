import { describe, expect, it } from 'bun:test';
import { relationToOwner } from '@template/db/utils/relationToOwner';

describe('relationToOwner', () => {
  it('finds the grantee relation of an ArtifactPermission for every kind of owner', () => {
    expect(relationToOwner('ArtifactPermission', 'User')).toEqual({
      relation: 'granteeUser',
      axisField: 'granteeModel',
    });
    expect(relationToOwner('ArtifactPermission', 'Organization')).toEqual({
      relation: 'granteeOrganization',
      axisField: 'granteeModel',
    });
    expect(relationToOwner('ArtifactPermission', 'OrganizationUser')).toEqual({
      relation: 'granteeOrganizationUser',
      axisField: 'granteeModel',
    });
    expect(relationToOwner('ArtifactPermission', 'Space')).toEqual({
      relation: 'granteeSpace',
      axisField: 'granteeModel',
    });
    expect(relationToOwner('ArtifactPermission', 'SpaceUser')).toEqual({
      relation: 'granteeSpaceUser',
      axisField: 'granteeModel',
    });
  });

  it('finds the sender relation of a CommunicationLog for every kind of sender', () => {
    expect(relationToOwner('CommunicationLog', 'User')).toEqual({
      relation: 'senderUser',
      axisField: 'senderModel',
    });
    expect(relationToOwner('CommunicationLog', 'Organization')).toEqual({
      relation: 'senderOrganization',
      axisField: 'senderModel',
    });
    expect(relationToOwner('CommunicationLog', 'OrganizationUser')).toEqual({
      relation: 'senderOrganizationUser',
      axisField: 'senderModel',
    });
    expect(relationToOwner('CommunicationLog', 'Space')).toEqual({
      relation: 'senderSpace',
      axisField: 'senderModel',
    });
    expect(relationToOwner('CommunicationLog', 'SpaceUser')).toEqual({
      relation: 'senderSpaceUser',
      axisField: 'senderModel',
    });
  });

  it('finds an owner relation, polymorphic or plain', () => {
    expect(relationToOwner('Contact', 'Organization')).toEqual({
      relation: 'organization',
      axisField: 'ownerModel',
    });
    expect(relationToOwner('AuthProvider', 'Organization')).toEqual({
      relation: 'organization',
    });
  });

  it('refuses a pair with several relations and none on the owner axis, and a pair with none', () => {
    expect(() => relationToOwner('Inquiry', 'Organization')).toThrow('so none is its owner');
    expect(() => relationToOwner('Entitlement', 'OrganizationUser')).toThrow(
      'so none is its owner',
    );
    expect(() => relationToOwner('Flow', 'Organization')).toThrow('so none is its owner');
  });
});
