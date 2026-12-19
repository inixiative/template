/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';
import { resourceBindingPicks } from '#/modules/resourceBinding/schemas/resourceBindingPicks';

export const meReadManyResourceBindingsRoute = readRoute({
  model: Modules.me,
  submodel: Modules.resourceBinding,
  many: true,
  selfAuthorized: 'meReadManyResourceBindings',
  paginate: true,
  skipId: true,
  filterLens: {
    parent: lensFor('ResourceBinding'),
    root: { picks: resourceBindingPicks },
  },
  responseSchema: ResourceBindingScalarSchema,
  tags: [OpenApiTags.me, OpenApiTags.resourceBinding],
  description: 'Lists ResourceBindings owned by the current user.',
});
