/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */
import { db, polymorphicKeyColumns } from '@template/db';
import type { BillingAccount, BillingResource } from '@template/db/generated/client/client';
import type { Permix } from '@template/permissions/client';
import { pick } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import type { BillingResourceCreateInput } from '#/modules/billingResource/schemas/billingResourceSchemas';

/** Assigns a billing account to a resource, in place of the one it has. */
export const createBillingResource = (
  permix: Permix,
  { billingAccountId, resourceModel, ...input }: BillingResourceCreateInput,
): Promise<BillingResource> =>
  db.txn(async () => {
    const [billingAccount] = await db.findForUpdate<BillingAccount>('BillingAccount', {
      id: billingAccountId,
    });
    if (!billingAccount) throw makeError({ status: 404, message: 'Billing account not found' });

    const columns = polymorphicKeyColumns('BillingResource', 'resourceModel', resourceModel);
    const resource = { resourceModel, ...pick(input, columns as (keyof typeof input)[]) };
    const [current] = await db.findForUpdate<BillingResource>('BillingResource', resource, {
      upserting: true,
    });
    if (current) {
      await validateRecordPermission(permix, 'billingResource', current, 'delete');
      await db.billingResource.update({
        where: { id: current.id },
        data: { deletedAt: new Date() },
      });
    }

    return db.billingResource.create({ data: { billingAccountId, ...resource } });
  });
