/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses primitive:errors
 */
import type { Artifact } from '@template/db/generated/client/client';
import { ArtifactKind } from '@template/db/generated/client/enums';
import { makeError } from '#/lib/errors';

export const validateFileArtifact = (artifact: Pick<Artifact, 'kind'>): void => {
  if (artifact.kind !== ArtifactKind.file) {
    throw makeError({
      status: 422,
      message: 'File operations are only supported on file artifacts',
    });
  }
};
