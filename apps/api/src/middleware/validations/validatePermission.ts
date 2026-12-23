import type { Action } from '@template/permissions/client';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { makeMiddleware } from '#/lib/utils/makeMiddleware';

export const validatePermission = makeMiddleware<Action>((action) => async (c, next) => {
  const resource = c.get('resource');
  const resourceType = c.get('resourceType');

  if (!resource || !resourceType)
    throw new Error(`validatePermission(${JSON.stringify(action)}) needs a loaded resource`);

  await validateRecordPermission(
    c.get('permix'),
    resourceType,
    resource as Record<string, unknown>,
    action,
  );

  await next();
});
