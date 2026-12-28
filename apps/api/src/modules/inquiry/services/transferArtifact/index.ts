/**
 * @atlas
 * @kind service
 * @partOf feature:inquiry, feature:files
 * @uses infrastructure:prisma
 */
import { db, requiredPolymorphicKeyColumn, rowPolymorphicAxisPointsAt } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import { InquiryResourceModel } from '@template/db/generated/client/enums';
import { isContainerKind } from '@template/shared/artifact';
import {
  type TransferArtifactContent,
  type TransferArtifactResolutionInput,
  transferArtifactContentSchema,
  transferArtifactResolutionInputSchema,
} from '@template/shared/inquiry';
import { makeError } from '#/lib/errors';
import {
  fetchOwnerRootArtifact,
  type OwnedArtifact,
  ownerColumns,
  sameArtifactOwner,
  withArtifactOwnersLock,
} from '#/modules/artifact/services/artifactOwner';
import { writePlacement } from '#/modules/artifact/services/artifactPlacementUtils';
import { copyArtifactInto } from '#/modules/artifact/services/copyArtifact';
import type { Inquiry, InquiryService } from '#/modules/inquiry/services/types';
import { openInquiryWhere } from '#/modules/inquiry/validations/validateInquiryStatus';
import { reconcileCapturedBindings } from '#/modules/resourceBinding/services/applyBindingReconciliation';
import { captureBindingsBeforeChange } from '#/modules/resourceBinding/services/captureBindingSnapshot';
import { ownerMapKey } from '#/modules/resourceBinding/services/fetchOwnerPermix';
import { withoutHookBindingReconcile } from '#/modules/resourceBinding/services/reconcileScope';

const PARTIES = [
  InquiryResourceModel.User,
  InquiryResourceModel.Organization,
  InquiryResourceModel.Space,
];

type Party = { model: 'User' | 'Organization' | 'Space'; id: string };

const party = (inquiry: Partial<Inquiry>, axis: 'sourceModel' | 'targetModel'): Party => {
  const target = rowPolymorphicAxisPointsAt(inquiry as Record<string, unknown>, 'Inquiry', axis);
  if (!target || !PARTIES.includes(target.model as (typeof PARTIES)[number])) {
    throw makeError({
      status: 422,
      message: 'An artifact moves between a user, an organization or a space',
    });
  }
  return target as Party;
};

const fetchOwnerOf = async ({ model, id }: Party): Promise<OwnedArtifact> => {
  if (model === 'Space') {
    const space = await db.space.findUnique({ where: { id } });
    if (!space) throw makeError({ status: 404, message: 'Space not found' });
    return ownerColumns({ ownerModel: 'Space', organizationId: space.organizationId, spaceId: id });
  }
  return ownerColumns({
    ownerModel: model,
    [requiredPolymorphicKeyColumn('Artifact', 'ownerModel', model)]: id,
  });
};

const validateTransferableArtifact = (
  artifact: Artifact | null | undefined,
  expectedOwner: OwnedArtifact,
): Artifact => {
  if (!artifact || !sameArtifactOwner(artifact, expectedOwner)) {
    throw makeError({ status: 404, message: 'Artifact not found' });
  }
  if (isContainerKind(artifact.kind)) {
    throw makeError({
      status: 422,
      message: 'Containers are not transferable yet; transfer what is inside them',
    });
  }
  return artifact;
};

const ensureTrackingBinding = async (artifactId: string, owner: OwnedArtifact) => {
  const existingBinding = await db.resourceBinding.findFirst({
    where: {
      ...owner,
      sourceModel: 'Artifact',
      sourceArtifactId: artifactId,
      targetModel: null,
      bindingType: null,
    },
  });
  if (!existingBinding) {
    await db.resourceBinding.create({
      data: {
        ...owner,
        sourceModel: 'Artifact',
        sourceArtifactId: artifactId,
        targetModel: null,
        bindingType: null,
      },
    });
  }
};

export const transferArtifactService: InquiryService<
  TransferArtifactContent,
  TransferArtifactResolutionInput,
  TransferArtifactResolutionInput
> = {
  contentSchema: transferArtifactContentSchema,
  resolutionInputSchema: transferArtifactResolutionInputSchema,
  resolutionSchema: transferArtifactResolutionInputSchema,
  defaultExpirationDays: 30,

  validate: async (inquiry, content) => {
    const source = party(inquiry, 'sourceModel');
    const [artifact, expectedOwner] = await Promise.all([
      db.artifact.findUnique({ where: { id: content.artifactId } }),
      fetchOwnerOf(source),
    ]);
    validateTransferableArtifact(artifact, expectedOwner);
    const open = await db.inquiry.count({
      where: {
        ...openInquiryWhere(),
        type: 'transferArtifact',
        content: { path: ['artifactId'], equals: content.artifactId },
        ...(inquiry.id ? { id: { not: inquiry.id } } : {}),
      },
    });
    if (open > 0) {
      throw makeError({ status: 409, message: 'This artifact already has an open transfer' });
    }
    if (inquiry.targetModel) {
      const target = party(inquiry, 'targetModel');
      if (target.model === source.model && target.id === source.id) {
        throw makeError({ status: 422, message: 'The artifact already belongs to that owner' });
      }
    }
  },

  handleApprove: async (_c, inquiry, content, response) => {
    const source = party(inquiry, 'sourceModel');
    const target = party(inquiry, 'targetModel');
    if (target.model === source.model && target.id === source.id) {
      throw makeError({ status: 422, message: 'The artifact already belongs to that owner' });
    }
    const sourceOwner = await fetchOwnerOf(source);
    const targetOwner = await fetchOwnerOf(target);

    await withArtifactOwnersLock([sourceOwner, targetOwner], async () => {
      const [lockedRow] = await db.findForUpdate<Artifact>('Artifact', { id: content.artifactId });
      const artifact = validateTransferableArtifact(lockedRow, sourceOwner);
      const allowTracking = response.allowTracking ?? content.allowTracking;
      const tracked = content.keepTracking && allowTracking !== false;

      const preExistingCopyByOwner = new Map<string, Artifact>();
      if (content.keepTracking && allowTracking === false) {
        const sourceRoot = await fetchOwnerRootArtifact(sourceOwner);
        const retainedCopy = await copyArtifactInto(artifact, sourceRoot, { includeHistory: true });
        preExistingCopyByOwner.set(ownerMapKey(sourceOwner), retainedCopy);
      }
      // Capture pre-transfer binding state before wiping permissions/placements and switching owner.
      const bindingSnapshot = await captureBindingsBeforeChange([artifact.id]);
      await withoutHookBindingReconcile([artifact.id], async () => {
        await db.artifactPermission.updateManyAndReturn({
          where: { artifactId: artifact.id },
          data: { deletedAt: new Date() },
        });
        if (tracked) {
          await db.artifactPermission.create({
            data: {
              artifactId: artifact.id,
              granteeModel: source.model,
              role: 'viewer',
              [requiredPolymorphicKeyColumn('ArtifactPermission', 'granteeModel', source.model)]:
                source.id,
            },
          });
        }
        // why: switch owner and place at target root before deleting old placements so orphan-reparenting stays idle.
        const transferred = await db.artifact.update({
          where: { id: artifact.id },
          data: {
            ...targetOwner,
            effectiveReadAccess: 'private',
            effectiveOperateAccess: 'private',
          },
        });
        const targetRoot = await fetchOwnerRootArtifact(targetOwner);
        const existingAtTargetRoot = await db.artifactPlacement.findFirst({
          where: { artifactId: transferred.id, containerArtifactId: targetRoot.id },
        });
        const targetPlacement = existingAtTargetRoot
          ? await db.artifactPlacement.update({
              where: { id: existingAtTargetRoot.id },
              data: { readAccess: 'private', operateAccess: 'private' },
            })
          : await writePlacement(transferred, targetRoot, {
              readAccess: 'private',
              operateAccess: 'private',
            });
        await db.artifactPlacement.deleteMany({
          where: {
            artifactId: artifact.id,
            id: { not: targetPlacement.id },
            containerArtifact: { OR: [sourceOwner, targetOwner] },
          },
        });
      });
      await reconcileCapturedBindings(bindingSnapshot, {
        preExistingCopyByOwner:
          preExistingCopyByOwner.size > 0 ? preExistingCopyByOwner : undefined,
      });
      if (tracked) await ensureTrackingBinding(artifact.id, sourceOwner);
    });
  },
};
