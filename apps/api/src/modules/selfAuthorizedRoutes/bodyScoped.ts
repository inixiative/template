/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 *
 * Mutations whose authorization depends on keys, grants, or secondary target resources
 * named in the request body (unavailable to pre-validation route middleware).
 * Ordered by module.
 */
export const bodyScopedRoutes = {
  // artifact
  artifactCreateArtifactPlacement:
    '`createArtifactPlacement` checks `create` at the container or owner the body names.',

  // integration
  integrationCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  integrationUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // integrationFamily
  integrationFamilyUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // me
  meCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  meUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // organization
  organizationCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  organizationUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // organizationUser
  organizationUserCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  organizationUserUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // project
  projectCreateProjectIntegration:
    '`upsertProjectIntegration` checks the caller on the project and on the integration the body names.',
  projectUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // projectIntegration
  projectIntegrationUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // space
  spaceCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  spaceUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // spaceUser
  spaceUserCreateToken:
    '`createToken` checks `create` on the token the body describes, and the grant it carries.',
  spaceUserUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
} as const satisfies Record<string, string>;
