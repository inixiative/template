/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { ownerArtifactPlacementsQuery } from '#/modules/artifactPlacement/queries/ownerArtifactPlacementsQuery';
import { organizationReadManyArtifactPlacementsRoute } from '#/modules/organization/routes/organizationReadManyArtifactPlacements';

export const organizationReadManyArtifactPlacementsController = makeController(
  organizationReadManyArtifactPlacementsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(
      c,
      db.artifactPlacement,
      await ownerArtifactPlacementsQuery(c),
    );
    return respond.ok(data, { pagination });
  },
);
