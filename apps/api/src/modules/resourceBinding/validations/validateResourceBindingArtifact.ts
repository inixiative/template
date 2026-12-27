/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { check } from '@inixiative/json-rules';
import { db } from '@template/db';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { normalizedContentType } from '@template/shared/artifact';
import type { ResourceBindingType } from '@template/shared/resourceBinding';
import { boundArtifactRules } from '#/hooks/rules/resourceBindingRules';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import { fetchResourceBindingOwnerPermix, type OwnerRef } from '#/lib/permissions/ownerPermissions';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { validateNotRootArtifact } from '#/modules/artifact/validations/validateNotRootArtifact';

export const validateResourceBindingArtifact = async (
  permix: Permix,
  owner: OwnerRef,
  sourceArtifactId: string,
  type?: ResourceBindingType,
): Promise<void> => {
  const artifact = await db.artifact.findUnique({ where: { id: sourceArtifactId } });
  if (!artifact) {
    throw makeError({ status: 404, message: 'Artifact not found' });
  }

  await validateRecordPermission(permix, 'artifact', artifact, 'read');
  validateNotRootArtifact(artifact, 'Root artifacts cannot be bound');

  const bindingOwnerPermix = await fetchResourceBindingOwnerPermix(owner);
  if (!(await holdsOnRecord(bindingOwnerPermix, 'artifact', artifact, 'read'))) {
    throw makeError({
      status: 422,
      message: `${owner.ownerModel} does not have read access to this artifact`,
    });
  }

  if (!type) return;
  const latestVersion = await db.fileVersion.findFirst({
    where: { artifactId: artifact.id, status: FileVersionStatus.active },
    orderBy: { version: 'desc' },
  });
  const result = check(boundArtifactRules(type), {
    ...artifact,
    contentType: latestVersion ? normalizedContentType(latestVersion.contentType) : null,
  });
  if (result !== true) throw makeError({ status: 422, message: String(result) });
};
