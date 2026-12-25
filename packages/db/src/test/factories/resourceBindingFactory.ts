/**
 * @atlas
 * @kind factory
 * @partOf infrastructure:prisma
 * @uses none
 */
import { registerFactory } from '@template/db/test/factory';

const resourceBindingFactory = registerFactory('ResourceBinding', {
  defaults: () => ({}),
  dependencies: {
    user: {
      modelName: 'User',
      foreignKey: { id: 'userId' },
      required: false,
    },
    organization: {
      modelName: 'Organization',
      foreignKey: { id: 'organizationId' },
      required: false,
    },
    space: {
      modelName: 'Space',
      foreignKey: { id: 'spaceId', organizationId: 'organizationId' },
      required: false,
    },
    sourceArtifact: {
      modelName: 'Artifact',
      foreignKey: { id: 'sourceArtifactId' },
      required: false,
    },
    targetOrganization: {
      modelName: 'Organization',
      foreignKey: { id: 'targetOrganizationId' },
      required: false,
    },
    targetSpace: {
      modelName: 'Space',
      foreignKey: { id: 'targetSpaceId', organizationId: 'targetOrganizationId' },
      required: false,
    },
    targetUser: {
      modelName: 'User',
      foreignKey: { id: 'targetUserId' },
      required: false,
    },
    targetCustomerRelationship: {
      modelName: 'CustomerRelationship',
      foreignKey: { id: 'targetCustomerRelationshipId' },
      required: false,
    },
  },
});

export const buildResourceBinding = resourceBindingFactory.build;
export const createResourceBinding = resourceBindingFactory.create;
