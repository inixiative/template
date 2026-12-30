/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { polymorphicArmColumnValues, toModelName } from '@template/db';
import { EmailOwnerModel } from '@template/db/generated/client/enums';
import type { EmailOwnerRef } from '@template/email/render/owner';
import type { Context } from 'hono';
import { actingUser } from '#/lib/context/actingUser';
import { makeError } from '#/lib/errors';
import type { AppEnv } from '#/types/appEnv';

export const contextEmailOwner = (c: Context<AppEnv>): EmailOwnerRef => {
  const resourceType = c.get('resourceType');
  const resource = c.get('resource') as Record<string, unknown> | undefined;
  if (resourceType && resource) {
    const model = toModelName(resourceType);
    if (model in EmailOwnerModel) {
      const columns = polymorphicArmColumnValues('EmailTemplate', 'ownerModel', model, resource);
      const values = Object.values(columns);
      if (values.length > 0 && values.every((value) => typeof value === 'string')) {
        return {
          ownerModel: model as EmailOwnerModel,
          ...(columns as Omit<EmailOwnerRef, 'ownerModel'>),
        };
      }
    }
  }
  const user = actingUser(c);
  if (!user) throw makeError({ status: 401, message: 'Unauthorized' });
  return { ownerModel: 'User', userId: user.id };
};
