/**
 * @atlas
 * @kind route
 * @partOf feature:billing
 * @uses infrastructure:billing, infrastructure:prisma, primitive:errors
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { db } from '@template/db';
import { billingRegistry } from '#/lib/billing';
import { makeError } from '#/lib/errors';
import { syncBillingAccount } from '#/modules/billingAccount/services/syncBillingAccount';
import type { AppEnv } from '#/types/appEnv';

export const billingWebhooksRouter = new OpenAPIHono<AppEnv>();

billingWebhooksRouter.post('/:provider', async (c) => {
  const providerName = c.req.param('provider');
  if (!billingRegistry.has(providerName))
    throw makeError({ status: 404, message: `Unknown billing provider: ${providerName}` });

  const { provider, verifyAndParseWebhook } = billingRegistry.get(providerName);
  const { externalCustomerId } = verifyAndParseWebhook({
    rawBody: await c.req.text(),
    headers: c.req.raw.headers,
  });

  const billingAccount =
    externalCustomerId &&
    (await db.billingAccount.findFirst({ where: { provider, externalCustomerId } }));
  if (billingAccount) await syncBillingAccount(billingAccount);

  return c.json({ status: 'ok' });
});
