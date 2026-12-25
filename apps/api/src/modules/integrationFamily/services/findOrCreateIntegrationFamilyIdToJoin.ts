/**
 * @atlas
 * @kind service
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { providerAuthenticatesThroughIntegrationFamily } from '@inixiative/integrations/catalog/providerAuthenticatesThroughIntegrationFamily';
import { db, polymorphicKeyColumns } from '@template/db';
import type { Integration, IntegrationFamily } from '@template/db/generated/client/client';
import { pick } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import { fetchFreeIntegrationFamilyName } from '#/modules/integrationFamily/services/fetchFreeIntegrationFamilyName';

type NewIntegration = Pick<Integration, 'ownerModel'> &
  Partial<
    Pick<Integration, 'provider' | 'integrationFamilyId' | 'userId' | 'organizationId' | 'spaceId'>
  >;

export const findOrCreateIntegrationFamilyIdToJoin = async (
  integration: NewIntegration,
): Promise<string | null> => {
  if (integration.integrationFamilyId) return integration.integrationFamilyId;
  const key = findProvider(integration.provider)?.integrationFamily;
  if (!key) return null;

  const owner = {
    key,
    ...pick(integration as Record<string, unknown>, [
      'ownerModel',
      ...polymorphicKeyColumns('IntegrationFamily', 'ownerModel', integration.ownerModel),
    ]),
  } as Pick<IntegrationFamily, 'key' | 'ownerModel'>;
  const families = await db.findForUpdate<Pick<IntegrationFamily, 'id'>>(
    'IntegrationFamily',
    owner,
    { upserting: true },
  );
  const [only, ...others] = families;
  if (others.length)
    throw makeError({
      status: 422,
      message: `This owner has ${families.length} ${key} integration families; choose one with integrationFamilyId`,
    });
  if (only) return only.id;
  if (providerAuthenticatesThroughIntegrationFamily(integration.provider))
    throw makeError({
      status: 422,
      message: `${integration.provider} signs in through the ${key} integration family; set up a ${key} family for this owner first`,
    });
  const name = await fetchFreeIntegrationFamilyName(owner);
  return (await db.integrationFamily.create({ data: { ...owner, name } })).id;
};
