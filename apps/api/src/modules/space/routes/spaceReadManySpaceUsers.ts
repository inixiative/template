/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { labelledId, lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import { spaceUserReadResponseSchema } from '#/modules/spaceUser/schemas/spaceUserSchemas';
import { userPublicSchema } from '#/modules/user/schemas/userPublicSchema';

const responseSchema = spaceUserReadResponseSchema.extend({
  user: userPublicSchema,
});

export const spaceReadManySpaceUsersRoute = readRoute({
  model: Modules.space,
  submodel: Modules.spaceUser,
  many: true,
  paginate: true,
  filterLens: {
    parent: lensFor('SpaceUser'),
    root: { relations: { user: { ...labelledId(), picks: ['id', 'name', 'email'] } } },
  },
  responseSchema,
  permission: 'read',
  tags: [OpenApiTags.spaceUser, OpenApiTags.user],
});
