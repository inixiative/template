/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 */
export type SelfAuthorizedRouteCategory =
  | 'filteredList'
  | 'granteeCheckedList'
  | 'bodyScoped'
  | 'entitlementWriter'
  | 'transition'
  | 'authenticatedOnly'
  | 'rootCreate';

type SelfAuthorizedRouteEntry = {
  category: SelfAuthorizedRouteCategory;
  reason: string;
};

export const selfAuthorizedRoutes = {
  artifactCreateArtifactPlacement: {
    category: 'bodyScoped',
    reason: '`createArtifactPlacement` checks `create` at the container or owner the body names.',
  },
  batchExecute: {
    category: 'authenticatedOnly',
    reason:
      "Requires a credential (`validateAuthenticatedMiddleware`); each request in the batch runs its own route's check.",
  },
  identifyRead: {
    category: 'authenticatedOnly',
    reason: "Answers with the caller's own actor; 401 without a credential.",
  },
  integrationCreateToken: {
    category: 'bodyScoped',
    reason:
      '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  },
  integrationFamilyUpdateManySettings: {
    category: 'bodyScoped',
    reason: "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  },
  integrationUpdateManySettings: {
    category: 'bodyScoped',
    reason: "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  },
  meCreateToken: {
    category: 'bodyScoped',
    reason:
      '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  },
  meReadManyArtifactPermissions: {
    category: 'granteeCheckedList',
    reason:
      '`ownerArtifactPermissionsQuery` runs `holdsOnRecord` on a grantee-side pseudo `artifactPermission` and throws 403 before scoping the list.',
  },
  meReadManyArtifactPlacements: {
    category: 'filteredList',
    reason:
      'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  },
  meReadManyArtifacts: {
    category: 'filteredList',
    reason: 'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  },
  meReadManyProjects: {
    category: 'filteredList',
    reason:
      'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  },
  meUpdateManySettings: {
    category: 'bodyScoped',
    reason: "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  },
  organizationCreate: {
    category: 'rootCreate',
    reason:
      "A top-level create has no loaded record or owner to declare on; the controller checks `create` on a pseudo organization (the rule admits a user or a user's delegate).",
  },
  organizationCreateToken: {
    category: 'bodyScoped',
    reason:
      '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  },
  organizationReadManyArtifactPermissions: {
    category: 'granteeCheckedList',
    reason:
      '`ownerArtifactPermissionsQuery` runs `holdsOnRecord` on a grantee-side pseudo `artifactPermission` and throws 403 before scoping the list.',
  },
  organizationReadManyArtifactPlacements: {
    category: 'filteredList',
    reason:
      'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  },
  organizationReadManyArtifacts: {
    category: 'filteredList',
    reason: 'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  },
  organizationReadManyProjects: {
    category: 'filteredList',
    reason:
      'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  },
  organizationUpdateManySettings: {
    category: 'bodyScoped',
    reason: "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  },
  organizationUserCreateManyEntitlements: {
    category: 'entitlementWriter',
    reason:
      'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  },
  organizationUserCreateToken: {
    category: 'bodyScoped',
    reason:
      '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  },
  organizationUserDeleteManyEntitlements: {
    category: 'entitlementWriter',
    reason:
      'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  },
  organizationUserReadManyArtifactPermissions: {
    category: 'granteeCheckedList',
    reason:
      '`ownerArtifactPermissionsQuery` runs `holdsOnRecord` on a grantee-side pseudo `artifactPermission` and throws 403 before scoping the list.',
  },
  organizationUserReadManyArtifactPlacements: {
    category: 'filteredList',
    reason:
      'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  },
  organizationUserReadManyArtifacts: {
    category: 'filteredList',
    reason: 'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  },
  organizationUserReadManyProjects: {
    category: 'filteredList',
    reason:
      'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  },
  organizationUserUpdate: {
    category: 'transition',
    reason: '`assertTransition` checks the role change the body asks for.',
  },
  organizationUserUpdateManySettings: {
    category: 'bodyScoped',
    reason: "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  },
  projectCreateProjectIntegration: {
    category: 'bodyScoped',
    reason:
      '`upsertProjectIntegration` checks the caller on the project and on the integration the body names.',
  },
  projectIntegrationUpdateManySettings: {
    category: 'bodyScoped',
    reason: "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  },
  projectUpdateManySettings: {
    category: 'bodyScoped',
    reason: "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  },
  spaceCreateToken: {
    category: 'bodyScoped',
    reason:
      '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  },
  spaceReadManyArtifactPermissions: {
    category: 'granteeCheckedList',
    reason:
      '`ownerArtifactPermissionsQuery` runs `holdsOnRecord` on a grantee-side pseudo `artifactPermission` and throws 403 before scoping the list.',
  },
  spaceReadManyArtifactPlacements: {
    category: 'filteredList',
    reason:
      'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  },
  spaceReadManyArtifacts: {
    category: 'filteredList',
    reason: 'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  },
  spaceReadManyProjects: {
    category: 'filteredList',
    reason:
      'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  },
  spaceUpdateManySettings: {
    category: 'bodyScoped',
    reason: "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  },
  spaceUserCreateManyEntitlements: {
    category: 'entitlementWriter',
    reason:
      'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  },
  spaceUserCreateToken: {
    category: 'bodyScoped',
    reason:
      '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  },
  spaceUserDeleteManyEntitlements: {
    category: 'entitlementWriter',
    reason:
      'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  },
  spaceUserReadManyArtifactPermissions: {
    category: 'granteeCheckedList',
    reason:
      '`ownerArtifactPermissionsQuery` runs `holdsOnRecord` on a grantee-side pseudo `artifactPermission` and throws 403 before scoping the list.',
  },
  spaceUserReadManyArtifactPlacements: {
    category: 'filteredList',
    reason:
      'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  },
  spaceUserReadManyArtifacts: {
    category: 'filteredList',
    reason: 'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  },
  spaceUserReadManyProjects: {
    category: 'filteredList',
    reason:
      'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  },
  spaceUserUpdate: {
    category: 'transition',
    reason: '`assertTransition` checks the role change the body asks for.',
  },
  spaceUserUpdateManySettings: {
    category: 'bodyScoped',
    reason: "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  },
  tokenDeleteManyEntitlements: {
    category: 'entitlementWriter',
    reason:
      'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  },
  userReadManyArtifactPlacements: {
    category: 'filteredList',
    reason:
      'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  },
  userReadManyArtifacts: {
    category: 'filteredList',
    reason: 'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  },
  userReadManyProjects: {
    category: 'filteredList',
    reason:
      'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  },
} as const satisfies Record<string, SelfAuthorizedRouteEntry>;

export type SelfAuthorizedRouteId = keyof typeof selfAuthorizedRoutes;
