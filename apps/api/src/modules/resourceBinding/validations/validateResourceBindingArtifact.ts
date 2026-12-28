/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { check } from '@inixiative/json-rules';
import { db } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import { ArtifactKind, FileVersionStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { normalizedContentType } from '@template/shared/artifact';
import type { ResourceBindingType } from '@template/shared/resourceBinding';
import { boundArtifactRules } from '#/hooks/rules/resourceBindingRules';
import { makeError } from '#/lib/errors';
import { validateNotRootArtifact } from '#/modules/artifact/validations/validateNotRootArtifact';
import { fetchArtifactMinimumReadableVersion } from '#/modules/fileVersion/services/fileVersionUtils';

export const validateResourceBindingArtifact = async (
  permix: Permix,
  sourceArtifactId: string,
  type?: ResourceBindingType,
): Promise<Artifact> => {
  const artifact = await db.artifact.findUnique({ where: { id: sourceArtifactId } });
  if (!artifact) {
    throw makeError({ status: 404, message: 'Artifact not found' });
  }

  validateNotRootArtifact(artifact, 'Root artifacts cannot be bound');

  let latestVersion = null;
  if (artifact.kind === ArtifactKind.file) {
    const minimumReadableVersion = await fetchArtifactMinimumReadableVersion(permix, artifact);
    latestVersion = await db.fileVersion.findFirst({
      where: {
        artifactId: artifact.id,
        status: FileVersionStatus.active,
        version: { gte: minimumReadableVersion },
      },
      orderBy: { version: 'desc' },
    });
    if (minimumReadableVersion > 1 && !latestVersion) {
      throw makeError({ status: 403, message: 'Forbidden' });
    }
  }

  if (type) {
    const result = check(boundArtifactRules(type), {
      ...artifact,
      contentType: latestVersion ? normalizedContentType(latestVersion.contentType) : null,
    });
    if (result !== true) throw makeError({ status: 422, message: String(result) });
  }
  return artifact;
};
