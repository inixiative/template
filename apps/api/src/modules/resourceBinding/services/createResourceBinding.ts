/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { db, hydrate, toPrismaJsonValue } from '@template/db';
import type { Artifact, ResourceBinding } from '@template/db/generated/client/client';
import { Role } from '@template/db/generated/client/enums';
import { check } from '@template/permissions/rebac';
import { artifactMinimumReadableVersion } from '@template/permissions/rebac/artifactAccess';
import { resourceBindingType } from '@template/shared/resourceBinding';
import { isUndefined, omitBy, pick } from 'es-toolkit';
import type { Context } from 'hono';
import { makeError } from '#/lib/errors';
import {
  contextArtifactOwner,
  type OwnedArtifact,
  ownerColumns,
} from '#/modules/artifact/services/artifactOwner';
import type {
  ResourceBindingCreateBody,
  ResourceBindingUpdateBody,
} from '#/modules/resourceBinding/schemas/resourceBindingSchemas';
import { fetchOwnerPermix } from '#/modules/resourceBinding/services/fetchOwnerPermix';
import { validateResourceBindingArtifact } from '#/modules/resourceBinding/validations/validateResourceBindingArtifact';
import type { AppEnv } from '#/types/appEnv';

const TARGET_COLUMNS = [
  'targetModel',
  'targetUserId',
  'targetOrganizationId',
  'targetSpaceId',
  'targetCustomerRelationshipId',
] as const;

export const resourceBindingAttributeData = (body: ResourceBindingUpdateBody) => ({
  order: body.order,
  mediaSettings: toPrismaJsonValue(body.mediaSettings),
  conditions: toPrismaJsonValue(body.conditions),
  preserveOnRevoke: body.preserveOnRevoke,
  readAccess: body.readAccess,
});

const ensureOwnerCanReadSourceArtifact = async (
  c: Context<AppEnv>,
  owner: OwnedArtifact,
  artifact: Artifact,
): Promise<{ needed: boolean; fromVersion: number }> => {
  const [ownerPermix, hydratedSource] = await Promise.all([
    fetchOwnerPermix(owner),
    hydrate('artifact', artifact),
  ]);
  if (artifactMinimumReadableVersion(ownerPermix, hydratedSource) !== null) {
    return { needed: false, fromVersion: 1 };
  }
  // why: when a caller binds an artifact their tenant/owner cannot read yet (e.g. an org admin binding
  // their personal private file as the org logo), auto-grant viewer to the owner so copy-on-revoke has
  // explicit backing — requiring the caller to hold manage on the source so a viewer cannot widen access.
  if (!check(c.get('permix'), 'artifact', hydratedSource, 'manage')) {
    throw makeError({
      status: 403,
      message: 'Binding owner cannot read this artifact and caller cannot grant it access',
    });
  }
  const callerFloor = artifactMinimumReadableVersion(c.get('permix'), hydratedSource) ?? 1;
  return { needed: true, fromVersion: callerFloor };
};

export const createResourceBinding = async (
  c: Context<AppEnv>,
  body: ResourceBindingCreateBody,
): Promise<ResourceBinding> => {
  const bindingType = body.bindingType ?? null;
  const columns = ownerColumns(contextArtifactOwner(c));
  const ownerAsTarget = {
    targetModel: columns.ownerModel,
    targetUserId: columns.userId,
    targetOrganizationId: columns.organizationId,
    targetSpaceId: columns.spaceId,
  };
  const explicitTarget = omitBy(pick(body, TARGET_COLUMNS), isUndefined);
  const target =
    bindingType && Object.keys(explicitTarget).length === 0 ? ownerAsTarget : explicitTarget;
  const type = resourceBindingType(target.targetModel, bindingType);

  let ownerGrant = { needed: false, fromVersion: 1 };
  if (body.sourceModel === 'Artifact' && body.sourceArtifactId) {
    const artifact = await validateResourceBindingArtifact(
      c.get('permix'),
      body.sourceArtifactId,
      type,
    );
    ownerGrant = await ensureOwnerCanReadSourceArtifact(c, columns, artifact);
  }

  return db.txn(async () => {
    if (ownerGrant.needed && body.sourceArtifactId) {
      const granteeWhere = {
        artifactId: body.sourceArtifactId,
        granteeModel: columns.ownerModel,
        granteeUserId: columns.userId,
        granteeOrganizationId: columns.organizationId,
        granteeSpaceId: columns.spaceId,
      };
      const existing = await db.artifactPermission.findFirst({ where: granteeWhere });
      if (existing) {
        await db.artifactPermission.update({
          where: { id: existing.id },
          data: { role: Role.viewer, expiresAt: null, fromVersion: ownerGrant.fromVersion },
        });
      } else {
        await db.artifactPermission.create({
          data: { ...granteeWhere, role: Role.viewer, fromVersion: ownerGrant.fromVersion },
        });
      }
    }
    return db.resourceBinding.create({
      data: {
        ...columns,
        ...target,
        bindingType,
        isUnique: type?.isUnique ?? false,
        sourceModel: body.sourceModel,
        sourceArtifactId: body.sourceArtifactId ?? null,
        url: body.url ?? null,
        ...resourceBindingAttributeData(body),
        readAccess: body.readAccess ?? type?.defaultReadAccess ?? 'private',
      },
    });
  });
};
