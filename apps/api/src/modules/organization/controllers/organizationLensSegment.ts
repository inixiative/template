/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:segment
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { organizationLensSegmentRoute } from '#/modules/organization/routes/organizationLensSegment';
import { fetchSegmentLens } from '#/modules/segment/services/fetchSegmentLens';

export const organizationLensSegmentController = makeController(
  organizationLensSegmentRoute,
  async (c, respond) =>
    respond.ok(await fetchSegmentLens('Organization', contextResource<'organization'>(c).id)),
);
