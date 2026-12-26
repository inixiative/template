/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { includeSegmentRuleReferences } from '#/modules/segment/queries/segmentIncludes';
import { attachRuleHealthToSegments } from '#/modules/segment/services/attachRuleHealthToSegments';
import { spaceReadManySegmentsRoute } from '#/modules/space/routes/spaceReadManySegments';

export const spaceReadManySegmentsController = makeController(
  spaceReadManySegmentsRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);

    const { data, pagination } = await paginate(c, db.segment, {
      where: { ownerModel: 'Space', spaceId: space.id },
      include: includeSegmentRuleReferences,
    });

    return respond.ok(await attachRuleHealthToSegments(data), { pagination });
  },
);
