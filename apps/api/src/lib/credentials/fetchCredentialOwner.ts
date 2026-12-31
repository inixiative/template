/**
 * @atlas
 * @kind query
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import type { RenewalOwner } from '@inixiative/integrations/credentials/renewalOwner';
import { db } from '@template/db';
import type { Credential } from '@template/db/generated/client/client';

export const fetchCredentialOwner = async ({
  resourceModel,
  resourceId: id,
}: Pick<Credential, 'resourceModel' | 'resourceId'>): Promise<RenewalOwner | null> => {
  if (resourceModel === 'IntegrationFamily') {
    const { key } = await db.integrationFamily.findUniqueOrThrow({ where: { id } });
    return { integrationFamily: key };
  }
  const { provider } = await db.integration.findUniqueOrThrow({ where: { id } });
  return provider ? { provider } : null;
};
