/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { db } from '@template/db';
import type { Integration } from '@template/db/generated/client/client';
import { makeError } from '#/lib/errors';

export const validateKeptIntegrationFamily = async (
  existing: Pick<Integration, 'integrationFamilyId'>,
  input: Partial<Pick<Integration, 'integrationFamilyId'>>,
) => {
  if (input.integrationFamilyId && input.integrationFamilyId !== existing.integrationFamilyId)
    throw makeError({
      status: 422,
      message:
        "This owner's integration of that provider already belongs to another integration family; its family cannot change",
    });
  if (!existing.integrationFamilyId) return;
  const integrationFamily = await db.withDeleted(() =>
    db.integrationFamily.findUniqueOrThrow({
      where: { id: existing.integrationFamilyId as string },
      select: { name: true, deletedAt: true },
    }),
  );
  if (integrationFamily.deletedAt)
    throw makeError({
      status: 422,
      message: `This integration's family "${integrationFamily.name}" is removed; revive it or set up its family again before connecting it`,
    });
};
