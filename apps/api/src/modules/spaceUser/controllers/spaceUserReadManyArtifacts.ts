/**
 * @atlas
 * @kind controller
 * @partOf feature:files, feature:tenancy
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { ownerArtifactsQuery } from '#/modules/artifact/queries/ownerArtifactsQuery';
import { spaceUserReadManyArtifactsRoute } from '#/modules/spaceUser/routes/spaceUserReadManyArtifacts';

export const spaceUserReadManyArtifactsController = makeController(
  spaceUserReadManyArtifactsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.artifact, await ownerArtifactsQuery(c));
    return respond.ok(data, { pagination });
  },
);
