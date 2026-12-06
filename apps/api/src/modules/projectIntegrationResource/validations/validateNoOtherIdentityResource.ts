/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations, feature:project
 * @uses infrastructure:prisma, primitive:errors
 */
import { db } from '@template/db';
import { makeError } from '#/lib/errors';

/**
 * Checks whether another not-deleted `ProjectIntegrationResource` already holds
 * `isIdentity: true` for this `ProjectIntegration`. Throws 409 if the caller
 * explicitly requests `isIdentity: true`, and returns whether a conflict exists
 * so omitted updates can demote cleanly on revive.
 */
export const validateNoOtherIdentityResource = async (
  projectIntegrationId: string,
  integrationResourceId: string,
  requestedIsIdentity: boolean | undefined,
): Promise<boolean> => {
  if (requestedIsIdentity === false) return false;
  const conflictingIdentity = await db.projectIntegrationResource.findFirst({
    where: {
      projectIntegrationId,
      isIdentity: true,
      integrationResourceId: { not: integrationResourceId },
    },
  });
  if (requestedIsIdentity === true && conflictingIdentity) {
    throw makeError({
      status: 409,
      message: 'Project already has an identity resource for this Integration',
    });
  }
  return Boolean(conflictingIdentity);
};
