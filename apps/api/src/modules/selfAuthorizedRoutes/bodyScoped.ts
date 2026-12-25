/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 *
 * Requests whose authorization depends on keys, grants, or secondary target resources
 * named in the request body or query (unavailable to pre-validation route middleware).
 * Ordered by module.
 */
export const bodyScopedRoutes = {
  // artifact
  artifactCreateArtifactPlacement:
    '`createArtifactPlacement` checks `create` at the container or owner the body names.',

  // billingResource
  billingResourceResolve:
    'The controller checks `read` on the target the query names, which is any of seven models.',

  // integration
  integrationUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // integrationFamily
  integrationFamilyUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // me
  meUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // organization
  organizationUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // organizationUser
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
  spaceUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",

  // spaceUser
  spaceUserUpdateManySettings:
    "`upsertResourceSettings` checks each key's own rule; the keys are in the body.",
} as const satisfies Record<string, string>;
