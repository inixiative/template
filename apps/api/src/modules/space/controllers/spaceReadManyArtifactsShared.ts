/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { ownerSharedArtifactsQuery } from '#/modules/artifact/queries/ownerSharedArtifactsQuery';
import { spaceReadManyArtifactsSharedRoute } from '#/modules/space/routes/spaceReadManyArtifactsShared';

export const spaceReadManyArtifactsSharedController = makeController(
  spaceReadManyArtifactsSharedRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.artifact, ownerSharedArtifactsQuery(c));
    return respond.ok(data, { pagination });
  },
);
