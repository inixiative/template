/**
 * @atlas
 * @kind query
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { db, polymorphicKeyColumns } from '@template/db';
import type { Integration } from '@template/db/generated/client/client';
import { pick } from 'lodash-es';
import { makeError } from '#/lib/errors';

type NewIntegration = Pick<Integration, 'ownerModel'> &
  Partial<
    Pick<Integration, 'provider' | 'integrationFamilyId' | 'userId' | 'organizationId' | 'spaceId'>
  >;

export const fetchIntegrationFamilyIdToJoin = async (
  integration: NewIntegration,
): Promise<string | null> => {
  if (integration.integrationFamilyId) return integration.integrationFamilyId;
  const key = findProvider(integration.provider)?.integrationFamily;
  if (!key) return null;

  const families = await db.integrationFamily.findMany({
    where: {
      key,
      ...pick(integration, [
        'ownerModel',
        ...polymorphicKeyColumns('Integration', 'ownerModel', integration.ownerModel),
      ]),
    },
    select: { id: true },
  });
  const [only, ...others] = families;
  if (!only)
    throw makeError({
      status: 422,
      message: `${integration.provider} belongs to the ${key} integration family; set up a ${key} family for this owner first`,
    });
  if (others.length)
    throw makeError({
      status: 422,
      message: `This owner has ${families.length} ${key} integration families; choose one with integrationFamilyId`,
    });
  return only.id;
};
