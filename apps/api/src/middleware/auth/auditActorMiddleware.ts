/**
 * @atlas
 * @kind middleware
 * @partOf feature:auth
 * @uses primitive:appEvents, feature:integrations
 */

import { auditActorContext } from '@template/db/lib/auditActorContext';
import { pick } from 'es-toolkit';
import type { Context, Next } from 'hono';
import { trustedClientAddress } from '#/lib/clientAddress';
import { actingUser } from '#/lib/context/actingUser';
import type { AppEnv } from '#/types/appEnv';

export const auditActorMiddleware = async (c: Context<AppEnv>, next: Next) => {
  const token = c.get('token');
  const acting = c.get('permix').getActor();

  const actor = {
    actorUserId: actingUser(c)?.id ?? token?.userId ?? null,
    actorSpoofUserId: c.get('spoofedBy')?.id ?? null,
    actorTokenId: token?.id ?? null,
    actor:
      acting?.model === 'User'
        ? { model: acting.model, record: pick(acting.record, ['id', 'platformRole']) }
        : acting,
    actorJobName: null,
    ipAddress: trustedClientAddress(c),
    userAgent: c.req.header('user-agent') ?? null,
    sourceInquiryId: null,
    integrationId: token?.integrationId ?? null,
  };

  return auditActorContext.scope(actor, () => next());
};
