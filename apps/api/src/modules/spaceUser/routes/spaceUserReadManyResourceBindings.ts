/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { resourceBindingPicks } from '#/modules/resourceBinding/schemas/resourceBindingPicks';

export const spaceUserReadManyResourceBindingsRoute = readRoute({
  model: Modules.spaceUser,
  submodel: Modules.resourceBinding,
  many: true,
  selfAuthorized: 'spaceUserReadManyResourceBindings',
  paginate: true,
  filterLens: {
    parent: lensFor('ResourceBinding'),
    root: { picks: resourceBindingPicks },
  },
  responseSchema: ResourceBindingScalarSchema,
  description: 'Lists ResourceBindings owned by this space member seat that the caller may read.',
});
