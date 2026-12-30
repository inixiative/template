/**
 * @atlas
 * @kind controller
 * @partOf feature:files, feature:tenancy
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { ownerSharedArtifactsQuery } from '#/modules/artifact/queries/ownerSharedArtifactsQuery';
import { organizationUserReadManyArtifactsSharedRoute } from '#/modules/organizationUser/routes/organizationUserReadManyArtifactsShared';

export const organizationUserReadManyArtifactsSharedController = makeController(
  organizationUserReadManyArtifactsSharedRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.artifact, ownerSharedArtifactsQuery(c));
    return respond.ok(data, { pagination });
  },
);
