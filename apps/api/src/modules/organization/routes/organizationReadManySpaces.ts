/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { SpaceScalarSchema } from '@template/db';
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const organizationReadManySpacesRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.space,
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('Space') },
  responseSchema: SpaceScalarSchema,
  permission: 'read',
  tags: [OpenApiTags.space, OpenApiTags.organization],
});
