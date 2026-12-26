/**
 * @atlas
 * @kind controller
 * @partOf feature:files, feature:tenancy
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { ownerArtifactPlacementsQuery } from '#/modules/artifactPlacement/queries/ownerArtifactPlacementsQuery';
import { spaceUserReadManyArtifactPlacementsRoute } from '#/modules/spaceUser/routes/spaceUserReadManyArtifactPlacements';

export const spaceUserReadManyArtifactPlacementsController = makeController(
  spaceUserReadManyArtifactPlacementsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(
      c,
      db.artifactPlacement,
      await ownerArtifactPlacementsQuery(c),
    );
    return respond.ok(data, { pagination });
  },
);
