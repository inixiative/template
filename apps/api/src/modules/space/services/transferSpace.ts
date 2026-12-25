/**
 * @atlas
 * @kind service
 * @partOf feature:tenancy
 * @uses infrastructure:prisma, primitive:appEvents, primitive:caching, feature:inquiry
 */
import { db } from '@template/db';
import type { Space } from '@template/db/generated/client/client';
import { Role } from '@template/db/generated/client/enums';
import { emitAppEvent } from '#/appEvents/emit';
import { enqueueJob } from '#/jobs/enqueue';
import { makeError } from '#/lib/errors';
import { validateSpaceSlugFree } from '#/modules/inquiry/validations/validateSpaceSlugFree';
import { clearSpaceRowCaches } from '#/modules/space/services/clearSpaceRowCaches';

export type TransferSpaceParams = {
  spaceId: string;
  organizationId: string;
  slug?: string;
};

export const transferSpace = async ({
  spaceId,
  organizationId,
  slug: requestedSlug,
}: TransferSpaceParams): Promise<Space> =>
  db.txn(async () => {
    const [space] = await db.findForUpdate<Space>('Space', { id: spaceId }, { changesKey: true });
    if (!space) throw makeError({ status: 404, message: 'The space being transferred is gone' });

    const slug = requestedSlug ?? space.slug;
    await validateSpaceSlugFree({ organizationId, slug });

    const transferredAt = new Date();
    await db.projectIntegration.updateManyAndReturn({
      where: {
        project: { spaceId },
        OR: [{ integration: { spaceId: null } }, { integration: { spaceId: { not: spaceId } } }],
      },
      data: { deletedAt: transferredAt },
    });
    await db.billingResource.updateManyAndReturn({
      where: {
        OR: [
          { resourceSpaceId: spaceId },
          { resourceProject: { spaceId } },
          { resourceProjectIntegration: { project: { spaceId } } },
        ],
        AND: [
          {
            OR: [
              { billingAccount: { spaceId: null } },
              { billingAccount: { spaceId: { not: spaceId } } },
            ],
          },
        ],
      },
      data: { deletedAt: transferredAt },
    });
    await db.spaceUser.updateManyAndReturn({
      where: {
        spaceId,
        user: { organizationUsers: { none: { organizationId } } },
      },
      data: { deletedAt: transferredAt },
    });
    const members = await db.withDeleted(() =>
      db.spaceUser.findMany({ where: { spaceId }, select: { userId: true } }),
    );
    // why: the space membership's key needs this row; a stamp no space membership carries keeps a hire from reviving them.
    const keyHeldAt = new Date(transferredAt.getTime() - 1);
    await db.organizationUser.createManyAndReturn({
      data: members.map(({ userId }) => ({
        organizationId,
        userId,
        role: Role.member,
        deletedAt: keyHeldAt,
      })),
      skipDuplicates: true,
    });

    await clearSpaceRowCaches(spaceId, organizationId);
    const moved = await db.space.update({ where: { id: spaceId }, data: { organizationId, slug } });
    db.onCommit(async () => {
      await enqueueJob('reconcileBillingGovernance', { organizationId, spaceId });
    });
    await emitAppEvent('space.updated', { space: moved });
    return moved;
  });
