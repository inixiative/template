/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:errors
 */
import { db } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import { ArtifactKind, FileVersionStatus, ReadAccess } from '@template/db/generated/client/enums';
import {
  isResourceBindingContentTypeAllowed,
  type ResourceBindingTypeDefinition,
} from '@template/shared/resourceBinding';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';
import { validateNotRootArtifact } from '#/modules/artifact/validations/validateNotRootArtifact';

export type BoundArtifactCheck = {
  artifactId: string;
  bindingType: string | null;
  definition: ResourceBindingTypeDefinition | null;
};

export const validateBoundArtifacts = async (checks: BoundArtifactCheck[]): Promise<void> => {
  if (checks.length === 0) return;

  const artifactsById = await fetchRowsById<Pick<Artifact, 'id' | 'kind' | 'effectiveReadAccess'>>(
    'Artifact',
    uniqMap(checks, (check) => check.artifactId),
    { id: true, kind: true, effectiveReadAccess: true },
  );

  const contentTypeChecks: {
    artifactId: string;
    bindingType: string;
    definition: ResourceBindingTypeDefinition;
  }[] = [];

  for (const check of checks) {
    const artifact = artifactsById[check.artifactId];
    if (!artifact) {
      throw makeError({ status: 404, message: 'Artifact not found' });
    }
    validateNotRootArtifact(artifact, 'Root artifacts cannot be bound');

    if (!check.definition) continue;
    if (!check.definition.accepts.kinds.includes(artifact.kind)) {
      throw makeError({
        status: 422,
        message: `Binding type '${check.bindingType}' does not accept artifact kind '${artifact.kind}'`,
      });
    }
    if (check.definition.requiresPublic && artifact.effectiveReadAccess !== ReadAccess.public) {
      throw makeError({
        status: 422,
        message: `Public binding type '${check.bindingType}' requires an artifact with public read access`,
      });
    }
    if (
      artifact.kind === ArtifactKind.file &&
      check.definition.accepts.contentTypePrefixes?.length &&
      check.bindingType
    ) {
      contentTypeChecks.push({
        artifactId: artifact.id,
        bindingType: check.bindingType,
        definition: check.definition,
      });
    }
  }

  if (contentTypeChecks.length === 0) return;

  const latestVersions = await db.fileVersion.findMany({
    where: {
      artifactId: { in: uniqMap(contentTypeChecks, (check) => check.artifactId) },
      status: FileVersionStatus.active,
    },
    orderBy: [{ artifactId: 'asc' }, { version: 'desc' }],
    distinct: ['artifactId'],
    select: { artifactId: true, contentType: true },
  });
  const contentTypeByArtifactId = new Map(
    latestVersions.map((version) => [version.artifactId, version.contentType]),
  );

  for (const contentTypeCheck of contentTypeChecks) {
    const contentType = contentTypeByArtifactId.get(contentTypeCheck.artifactId);
    if (!contentType) {
      throw makeError({
        status: 422,
        message: `Binding type '${contentTypeCheck.bindingType}' requires a file with an active uploaded version`,
      });
    }
    if (!isResourceBindingContentTypeAllowed(contentTypeCheck.definition, contentType)) {
      throw makeError({
        status: 422,
        message: `File contentType '${contentType}' is not accepted by binding type '${contentTypeCheck.bindingType}'`,
      });
    }
  }
};
