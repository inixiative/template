/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 *
 * Artifact permission lists whose query helper (`ownerArtifactPermissionsQuery`) runs
 * `holdsOnRecord` on a grantee-side pseudo `artifactPermission` record and throws 403
 * before scoping the list. Ordered by module.
 */
export const granteeCheckedListRoutes = {
  // me
  meReadManyArtifactPermissions:
    '`ownerArtifactPermissionsQuery` runs `holdsOnRecord` on a grantee-side pseudo `artifactPermission` and throws 403 before scoping the list.',

  // organization
  organizationReadManyArtifactPermissions:
    '`ownerArtifactPermissionsQuery` runs `holdsOnRecord` on a grantee-side pseudo `artifactPermission` and throws 403 before scoping the list.',

  // organizationUser
  organizationUserReadManyArtifactPermissions:
    '`ownerArtifactPermissionsQuery` runs `holdsOnRecord` on a grantee-side pseudo `artifactPermission` and throws 403 before scoping the list.',

  // space
  spaceReadManyArtifactPermissions:
    '`ownerArtifactPermissionsQuery` runs `holdsOnRecord` on a grantee-side pseudo `artifactPermission` and throws 403 before scoping the list.',

  // spaceUser
  spaceUserReadManyArtifactPermissions:
    '`ownerArtifactPermissionsQuery` runs `holdsOnRecord` on a grantee-side pseudo `artifactPermission` and throws 403 before scoping the list.',
} as const satisfies Record<string, string>;
