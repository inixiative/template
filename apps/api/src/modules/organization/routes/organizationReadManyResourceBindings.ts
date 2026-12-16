/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { ResourceBindingScalarSchema } from '@template/db';
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { Modules } from '#/modules/modules';
import { resourceBindingPicks } from '#/modules/resourceBinding/schemas/resourceBindingPicks';

export const organizationReadManyResourceBindingsRoute = readRoute({
  model: Modules.organization,
  submodel: Modules.resourceBinding,
  many: true,
  paginate: true,
  filterLens: {
    parent: lensFor('ResourceBinding'),
    root: { picks: resourceBindingPicks },
  },
  middleware: [validateSubmodelPermission('read')],
  responseSchema: ResourceBindingScalarSchema,
  description: 'Lists ResourceBindings attached to this organization.',
});
