import { hydrate } from '@template/db';
import type { Action } from '@template/permissions/client';
import { check } from '@template/permissions/rebac';
import { makeError } from '#/lib/errors';
import { makeMiddleware } from '#/lib/utils/makeMiddleware';

export const validatePermission = makeMiddleware<Action>((action) => async (c, next) => {
  const resource = c.get('resource');
  const resourceType = c.get('resourceType');
  const permix = c.get('permix');

  if (!resource || !resourceType)
    throw new Error(`validatePermission(${JSON.stringify(action)}) needs a loaded resource`);

  const hydrated = await hydrate(resourceType, resource as { id: string });

  if (!check(permix, resourceType, hydrated, action)) {
    throw makeError({ status: 403, message: 'Access denied' });
  }

  await next();
});
