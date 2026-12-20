/**
 * @atlas
 * @kind middleware
 * @partOf primitive:requestContext, primitive:authz
 * @uses primitive:errors
 */
import type { Context, Next } from 'hono';
import { actingUser } from '#/lib/context/actingUser';
import { makeError } from '#/lib/errors';
import { MODULE_RESOURCE_ALIASES, Modules } from '#/modules/modules';
import type { AppEnv } from '#/types/appEnv';

export const meResourceMiddleware = async (c: Context<AppEnv>, next: Next) => {
  const user = actingUser(c);
  if (!user) throw makeError({ status: 401, message: 'Authentication required' });
  c.set('resource', user);
  c.set('resourceType', MODULE_RESOURCE_ALIASES[Modules.me]);
  await next();
};
