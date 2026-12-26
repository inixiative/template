/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, feature:segment
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { organizationReadLensSegmentRoute } from '#/modules/organization/routes/organizationReadLensSegment';
import { fetchSegmentLens } from '#/modules/segment/services/fetchSegmentLens';

export const organizationReadLensSegmentController = makeController(
  organizationReadLensSegmentRoute,
  async (c, respond) =>
    respond.ok(await fetchSegmentLens('Organization', contextResource<'organization'>(c).id)),
);
