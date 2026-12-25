/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { UserScalarSchema } from '@template/db';
import { idLabelledByName, lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import { spaceUserReadResponseSchema } from '#/modules/spaceUser/schemas/spaceUserSchemas';

const responseSchema = spaceUserReadResponseSchema.extend({
  user: UserScalarSchema,
});

export const spaceReadManySpaceUsersRoute = readRoute({
  model: Modules.space,
  submodel: Modules.spaceUser,
  many: true,
  paginate: true,
  filterLens: {
    parent: lensFor('SpaceUser'),
    root: { relations: { user: { ...idLabelledByName, picks: ['id', 'name', 'email'] } } },
  },
  responseSchema,
  permission: 'read',
  tags: [OpenApiTags.spaceUser, OpenApiTags.user],
});
