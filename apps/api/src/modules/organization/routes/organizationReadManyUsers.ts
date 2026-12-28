/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import { organizationUserReadResponseSchema } from '#/modules/organizationUser/schemas/organizationUserSchemas';
import { userPublicSchema } from '#/modules/user/schemas/userPublicSchema';

const responseSchema = userPublicSchema.extend({
  organizationUser: organizationUserReadResponseSchema,
});

export const organizationReadManyUsersRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.user,
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('User') },
  responseSchema,
  permission: 'read',
  tags: [OpenApiTags.user, OpenApiTags.organizationUser],
});
