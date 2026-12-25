/**
 * @atlas
 * @kind controller
 * @partOf feature:segment
 * @uses primitive:routeTemplates, primitive:appEvents
 */
import { emitAppEvent } from '#/appEvents/emit';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { segmentUpdateManySegmentMembersRoute } from '#/modules/segment/routes/segmentUpdateManySegmentMembers';
import { updateManualSegmentMemberships } from '#/modules/segment/services/updateManualSegmentMemberships';

export const segmentUpdateManySegmentMembersController = makeController(
  segmentUpdateManySegmentMembersRoute,
  async (c, respond) => {
    const segment = contextResource<'segment'>(c);
    const { segmentMembers, diff } = await updateManualSegmentMemberships(
      segment,
      c.req.valid('json'),
    );
    await emitAppEvent('segment.manualMembershipsUpdated', { segment, segmentMembers, diff });
    return respond.ok(segmentMembers);
  },
);
