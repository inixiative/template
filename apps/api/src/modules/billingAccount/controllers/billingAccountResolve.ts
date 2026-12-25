/**
 * @atlas
 * @kind controller
 * @partOf feature:billing
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */
import { toAccessor } from '@template/db';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { makeController } from '#/lib/utils/makeController';
import { billingAccountResolveRoute } from '#/modules/billingAccount/routes/billingAccountResolve';
import {
  type BillableRecord,
  resolveBillingAccount,
} from '#/modules/billingAccount/services/resolveBillingAccount';

export const billingAccountResolveController = makeController(
  billingAccountResolveRoute,
  async (c, respond) => {
    const db = c.get('db');
    const permix = c.get('permix');
    const { resourceModel, resourceId } = c.req.valid('query');

    const record = (await db.delegate(resourceModel).findFirst({
      where: { id: resourceId },
      ...(resourceModel === 'ProjectIntegration' ? { include: { project: true } } : {}),
    })) as BillableRecord | null;
    if (!record) throw makeError({ status: 403, message: 'Access denied' });
    await validateRecordPermission(permix, toAccessor(resourceModel), record, 'read');

    const resolved = await resolveBillingAccount(resourceModel, record);
    if (!resolved)
      return respond.ok({
        status: null,
        source: null,
        resolvedFromModel: null,
        billingResourceId: null,
        billingAccount: null,
      });

    const { billingAccount, billingResource, resolvedFromModel } = resolved;
    const canReadBillingAccount = await holdsOnRecord(
      permix,
      'billingAccount',
      billingAccount,
      'read',
    );
    const canReadBillingResource =
      billingResource && (await holdsOnRecord(permix, 'billingResource', billingResource, 'read'));

    return respond.ok({
      status: billingAccount.status,
      source: billingResource ? 'billingResource' : 'ownerDefault',
      resolvedFromModel,
      billingResourceId: canReadBillingResource ? billingResource.id : null,
      billingAccount: canReadBillingAccount ? billingAccount : null,
    });
  },
);
