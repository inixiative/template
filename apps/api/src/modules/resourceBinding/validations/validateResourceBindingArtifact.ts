/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db } from '@template/db';
import {
  ArtifactKind,
  FileVersionStatus,
  ReadAccess,
  ResourceBindingOwnerModel,
} from '@template/db/generated/client/enums';
import {
  ActorModel,
  applyPermissions,
  createPermissions,
  type Permix,
  permissionEntryForOrganizationRole,
  permissionEntryForSpaceRole,
} from '@template/permissions';
import { permissionEntryForOwnUser } from '@template/permissions/roles/user';
import {
  isResourceBindingContentTypeAllowed,
  type ResourceBindingTypeDefinition,
} from '@template/shared/resourceBinding';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import type { OwnerRef } from '#/modules/artifact/services/artifactOwner';
import { validateArtifactPermission } from '#/modules/artifact/validations/validateArtifactPermission';

const fetchConsumerPermix = async (owner: OwnerRef): Promise<Permix> => {
  const permix = createPermissions();
  switch (owner.ownerModel) {
    case ResourceBindingOwnerModel.User:
      applyPermissions(permix, [{ entries: [permissionEntryForOwnUser(owner.userId!)] }]);
      return permix;
    case ResourceBindingOwnerModel.Organization:
      // why: use admin rather than owner so an org binding cannot silently reach private OrganizationUser or child Space artifacts via break-glass ownership.
      applyPermissions(permix, [
        { entries: [permissionEntryForOrganizationRole('admin', owner.organizationId!)] },
      ]);
      return permix;
    case ResourceBindingOwnerModel.Space:
      applyPermissions(permix, [
        { entries: [permissionEntryForSpaceRole('admin', owner.spaceId!)] },
      ]);
      return permix;
    case ResourceBindingOwnerModel.OrganizationUser: {
      const seat = await db.organizationUser.findUnique({
        where: {
          organizationId_userId: {
            organizationId: owner.organizationId!,
            userId: owner.userId!,
          },
        },
        select: { id: true },
      });
      if (!seat) throw makeError({ status: 404, message: 'OrganizationUser not found' });
      permix.setActor({
        model: ActorModel.Token,
        record: { ownerModel: 'OrganizationUser' },
      });
      applyPermissions(permix, [
        {
          entries: [
            permissionEntryForOrganizationRole('viewer', owner.organizationId!),
            { resource: 'db:OrganizationUser', id: seat.id, actions: { operate: true } },
          ],
        },
      ]);
      return permix;
    }
    case ResourceBindingOwnerModel.SpaceUser: {
      const seat = await db.spaceUser.findUnique({
        where: {
          organizationId_spaceId_userId: {
            organizationId: owner.organizationId!,
            spaceId: owner.spaceId!,
            userId: owner.userId!,
          },
        },
        select: { id: true },
      });
      if (!seat) throw makeError({ status: 404, message: 'SpaceUser not found' });
      permix.setActor({
        model: ActorModel.Token,
        record: { ownerModel: 'SpaceUser' },
      });
      applyPermissions(permix, [
        {
          entries: [
            permissionEntryForSpaceRole('viewer', owner.spaceId!),
            { resource: 'db:SpaceUser', id: seat.id, actions: { operate: true } },
          ],
        },
      ]);
      return permix;
    }
  }
};

export const validateResourceBindingArtifact = async (
  permix: Permix,
  owner: OwnerRef,
  bindingType: string | null,
  definition: ResourceBindingTypeDefinition | null,
  sourceArtifactId: string,
): Promise<void> => {
  const artifact = await db.artifact.findUnique({ where: { id: sourceArtifactId } });
  if (!artifact) {
    throw makeError({ status: 404, message: 'Artifact not found' });
  }
  await validateArtifactPermission(permix, artifact, 'read');

  if (artifact.kind === ArtifactKind.root) {
    throw makeError({ status: 422, message: 'Root artifacts cannot be bound' });
  }

  if (definition) {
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
  }

  const consumerPermix = await fetchConsumerPermix(owner);
  if (!(await holdsOnRecord(consumerPermix, 'artifact', artifact, 'read'))) {
    throw makeError({
      status: 422,
      message: `${owner.ownerModel} does not have read access to this artifact`,
    });
  }
};
