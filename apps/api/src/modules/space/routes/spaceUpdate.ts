/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { SpaceScalarInputSchema, SpaceScalarSchema } from '@template/db';
import { updateRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

// Note: Only basic fields (name, slug) are editable here.
// Deeper space updates (ownership transfer, settings changes) require Inquiry workflow.
export const spaceUpdateRoute = updateRoute({
  model: Modules.space,
  bodySchema: SpaceScalarInputSchema.pick({ name: true, slug: true }).partial(),
  responseSchema: SpaceScalarSchema,
  permission: 'manage',
});
