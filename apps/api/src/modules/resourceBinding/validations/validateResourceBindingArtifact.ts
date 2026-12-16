/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, polymorphicKeyColumnOrThrow, rowPolymorphicAxisPointsAt } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import { ArtifactKind, FileVersionStatus, ReadAccess } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import {
  isResourceBindingContentTypeAllowed,
  type ResourceBindingResource,
  type ResourceBindingTypeDefinition,
} from '@template/shared/resourceBinding';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { makeError } from '#/lib/errors';
import { validateArtifactPermission } from '#/modules/artifact/validations/validateArtifactPermission';

const isOwnedByBindingResource = (
  artifact: Artifact,
  resource: ModelRow<ResourceBindingResource>,
): boolean => {
  // why: guard ownerModel first so composite member arms (OrganizationUser, SpaceUser) never throw in rowPolymorphicAxisPointsAt.
  if (artifact.ownerModel !== resource.model) return false;
  const owner = rowPolymorphicAxisPointsAt(
    artifact as Record<string, unknown>,
    'Artifact',
    'ownerModel',
  );
  return owner?.id === resource.id;
};

export const validateResourceBindingArtifact = async (
  permix: Permix,
  resource: ModelRow<ResourceBindingResource>,
  bindingType: string,
  definition: ResourceBindingTypeDefinition,
  sourceArtifactId: string,
): Promise<void> => {
  const artifact = await db.artifact.findUnique({ where: { id: sourceArtifactId } });
  if (!artifact) {
    throw makeError({ status: 404, message: 'Artifact not found' });
  }
  await validateArtifactPermission(permix, artifact, 'read');

  if (!definition.accepts.kinds.includes(artifact.kind)) {
    throw makeError({
      status: 422,
      message: `Binding type '${bindingType}' does not accept artifact kind '${artifact.kind}'`,
    });
  }

  if (definition.requiresPublic && artifact.effectiveReadAccess !== ReadAccess.public) {
    throw makeError({
      status: 422,
      message: `Public binding type '${bindingType}' requires an artifact with public read access`,
    });
  }

  if (artifact.kind === ArtifactKind.file && definition.accepts.contentTypePrefixes?.length) {
    const latestVersion = await db.fileVersion.findFirst({
      where: { artifactId: artifact.id, status: FileVersionStatus.active },
      orderBy: { version: 'desc' },
    });
    if (!latestVersion) {
      throw makeError({
        status: 422,
        message: `Binding type '${bindingType}' requires a file with an active uploaded version`,
      });
    }
    if (!isResourceBindingContentTypeAllowed(definition, latestVersion.contentType)) {
      throw makeError({
        status: 422,
        message: `File contentType '${latestVersion.contentType}' is not accepted by binding type '${bindingType}'`,
      });
    }
  }

  if (!isOwnedByBindingResource(artifact, resource)) {
    const granteeColumn = polymorphicKeyColumnOrThrow(
      'ArtifactPermission',
      'granteeModel',
      resource.model,
    );
    const now = new Date();
    const directGrant = await db.artifactPermission.findFirst({
      where: {
        artifactId: artifact.id,
        granteeModel: resource.model,
        [granteeColumn]: resource.id,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    });
    if (!directGrant) {
      throw makeError({
        status: 422,
        message: `Binding a cross-owner artifact requires a direct, unexpired grant to this ${resource.model}`,
      });
    }
  }
};
