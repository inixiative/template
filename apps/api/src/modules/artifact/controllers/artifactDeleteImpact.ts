/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { fetchDeleteImpact } from '#/lib/deleteImpact/fetchDeleteImpact';
import { makeController } from '#/lib/utils/makeController';
import { artifactDeleteImpactRoute } from '#/modules/artifact/routes/artifactDeleteImpact';
import { fetchReparentedArtifactCount } from '#/modules/artifact/services/fetchReparentedArtifactCount';
import { validateNotRootArtifact } from '#/modules/artifact/validations/validateNotRootArtifact';

export const artifactDeleteImpactController = makeController(
  artifactDeleteImpactRoute,
  async (c, respond) => {
    const artifact = contextResource<'artifact'>(c);
    validateNotRootArtifact(artifact, 'Root container cannot be deleted');
    const [impact, reparentedArtifactCount] = await Promise.all([
      fetchDeleteImpact('Artifact', artifact),
      fetchReparentedArtifactCount(artifact),
    ]);
    return respond.ok({ ...impact, reparentedArtifactCount });
  },
);
