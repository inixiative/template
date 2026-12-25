/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 *
 * Collection reads that intentionally return only the rows the caller may read (`[]` if none)
 * via query-scoped filters (`ownerArtifactsQuery`, `ownerArtifactPlacementsQuery`,
 * `fetchSubmodelAdmittedRecordsWhere`) rather than throwing 403 on the parent owner.
 * Ordered by module.
 */
export const filteredListRoutes = {
  // me
  meReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  meReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  meReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  meReadManyResourceBindings:
    'Answers with the resource bindings the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',

  // organization
  organizationReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  organizationReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  organizationReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  organizationReadManyResourceBindings:
    'Answers with the resource bindings the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',

  // organizationUser
  organizationUserReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  organizationUserReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  organizationUserReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  organizationUserReadManyResourceBindings:
    'Answers with the resource bindings the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',

  // space
  spaceReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  spaceReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  spaceReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  spaceReadManyResourceBindings:
    'Answers with the resource bindings the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',

  // spaceUser
  spaceUserReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  spaceUserReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  spaceUserReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  spaceUserReadManyResourceBindings:
    'Answers with the resource bindings the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',

  // user
  userReadManyArtifactPlacements:
    'Answers with the placements the caller may read (`ownerArtifactPlacementsQuery`), not a 403.',
  userReadManyArtifacts:
    'Answers with the artifacts the caller may read (`ownerArtifactsQuery`), not a 403.',
  userReadManyProjects:
    'Answers with the projects the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
  userReadManyResourceBindings:
    'Answers with the resource bindings the caller may read (`fetchSubmodelAdmittedRecordsWhere`), not a 403.',
} as const satisfies Record<string, string>;
