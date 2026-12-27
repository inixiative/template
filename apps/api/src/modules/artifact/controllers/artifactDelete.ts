/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { makeController } from '#/lib/utils/makeController';
import { artifactDeleteRoute } from '#/modules/artifact/routes/artifactDelete';
import { withLockedArtifacts } from '#/modules/artifact/services/artifactOwner';
import { validateNotRootArtifact } from '#/modules/artifact/validations/validateNotRootArtifact';

export const artifactDeleteController = makeController(artifactDeleteRoute, async (c, respond) => {
  const permix = c.get('permix');
  const artifact = contextResource<'artifact'>(c);
  validateNotRootArtifact(artifact, 'Root container cannot be deleted');
  await withLockedArtifacts([artifact], async (locked) => {
    const target = locked.get(artifact.id)!;
    await validateRecordPermission(permix, 'artifact', target, 'delete');
    await db.artifact.update({ where: { id: target.id }, data: { deletedAt: new Date() } });
  });
  return respond.noContent();
});
