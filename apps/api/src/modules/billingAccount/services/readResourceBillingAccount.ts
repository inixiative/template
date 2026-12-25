/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses primitive:authz
 */
import type { BillingResourceResourceModel } from '@template/db/generated/client/enums';
import type { Context } from 'hono';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import type { ResolvedBillingAccountResponse } from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { resolveBillingAccount } from '#/modules/billingAccount/services/resolveBillingAccount';
import type { AppEnv } from '#/types/appEnv';

/**
 * Shared reader for every `GET /.../billingAccount/resolve` route. Reading the resource shows
 * whether something pays for it; the account and its assignment also need their own `read`.
 */
export const readResourceBillingAccount = async (
  c: Context<AppEnv>,
  resourceModel: BillingResourceResourceModel,
): Promise<ResolvedBillingAccountResponse> => {
  const permix = c.get('permix');
  const resolved = await resolveBillingAccount(resourceModel, c.get('resource') as { id: string });
  if (!resolved)
    return {
      status: null,
      source: null,
      resolvedFromModel: null,
      billingResourceId: null,
      billingAccount: null,
    };

  const { billingAccount, billingResource, resolvedFromModel } = resolved;
  const [readsBillingAccount, readsBillingResource] = await Promise.all([
    holdsOnRecord(permix, 'billingAccount', billingAccount, 'read'),
    billingResource && holdsOnRecord(permix, 'billingResource', billingResource, 'read'),
  ]);
  return {
    status: billingAccount.status,
    source: billingResource ? 'billingResource' : 'ownerDefault',
    resolvedFromModel,
    billingResourceId: billingResource && readsBillingResource ? billingResource.id : null,
    billingAccount: readsBillingAccount ? billingAccount : null,
  };
};
