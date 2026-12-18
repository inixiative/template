/**
 * @atlas
 * @kind config
 * @partOf primitive:routeTemplates
 * @uses none
 */
export const routesThatAuthorizeThemselves: Record<string, string> = {
  artifactCreateArtifactPlacement:
    '`createArtifactPlacement` checks `create` at the container or owner the body names.',
  batchExecute:
    "Requires a credential (`validateAuthenticatedMiddleware`); each request in the batch runs its own route's check.",
  identifyRead: "Answers with the caller's own actor; 401 without a credential.",
  integrationCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  integrationFamilyUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  integrationUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  meCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  meReadManyArtifactPermissions:
    '`ownerArtifactPermissionsQuery` checks the caller on the owner and scopes the list to it.',
  meReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  meReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  meReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  meUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  organizationCreate:
    "A top-level create has no loaded record or owner to declare on; the controller checks `create` on a pseudo organization (the rule admits a user or a user's delegate).",
  organizationCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  organizationReadManyArtifactPermissions:
    '`ownerArtifactPermissionsQuery` checks the caller on the owner and scopes the list to it.',
  organizationReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  organizationReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  organizationReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  organizationUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  organizationUserCreateManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  organizationUserCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  organizationUserDeleteManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  organizationUserReadManyArtifactPermissions:
    '`ownerArtifactPermissionsQuery` checks the caller on the owner and scopes the list to it.',
  organizationUserReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  organizationUserReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  organizationUserReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  organizationUserUpdate: '`assertTransition` checks the role change the body asks for.',
  organizationUserUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  projectCreateProjectIntegration:
    '`upsertProjectIntegration` checks the caller on the project and on the integration the body names.',
  projectIntegrationUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  projectUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  spaceCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  spaceReadManyArtifactPermissions:
    '`ownerArtifactPermissionsQuery` checks the caller on the owner and scopes the list to it.',
  spaceReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  spaceReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  spaceReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  spaceUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  spaceUserCreateManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  spaceUserCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  spaceUserDeleteManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  spaceUserReadManyArtifactPermissions:
    '`ownerArtifactPermissionsQuery` checks the caller on the owner and scopes the list to it.',
  spaceUserReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  spaceUserReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  spaceUserReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  spaceUserUpdate: '`assertTransition` checks the role change the body asks for.',
  spaceUserUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
  tokenCreateManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  tokenDeleteManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  tokenUpdate:
    '`validateTokenWrite` checks `create` on the token as it is and as the body will make it.',
  userReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  userReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  userReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
};
