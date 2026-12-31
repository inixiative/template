/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { providerAuthenticatesThroughIntegrationFamily } from '@inixiative/integrations/catalog/providerAuthenticatesThroughIntegrationFamily';
import { db } from '@template/db';

export const fetchIntegrationCredential = async (integrationId: string) => {
  const own = await db.credential.findFirst({
    where: { resourceIntegrationId: integrationId },
    orderBy: { id: 'desc' },
  });
  if (own) return own;
  const integration = await db.integration.findUnique({ where: { id: integrationId } });
  if (
    !integration?.integrationFamilyId ||
    !integration.provider ||
    !providerAuthenticatesThroughIntegrationFamily(integration.provider)
  )
    return null;
  return await db.credential.findFirst({
    where: { resourceIntegrationFamilyId: integration.integrationFamilyId },
    orderBy: { id: 'desc' },
  });
};
