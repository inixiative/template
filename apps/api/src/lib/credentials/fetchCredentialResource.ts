/**
 * @atlas
 * @kind query
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import type { RenewalOwner } from '@inixiative/integrations/credentials/renewalOwner';
import { db } from '@template/db';
import type {
  Credential,
  Integration,
  IntegrationFamily,
} from '@template/db/generated/client/client';

export type LoadedCredentialResource = (
  | { model: 'Integration'; row: Integration }
  | { model: 'IntegrationFamily'; row: IntegrationFamily }
) & {
  enabled: boolean;
  autoRenew: boolean;
  renewalOwner: RenewalOwner | null;
};

export const fetchCredentialResource = async (
  credential: Pick<Credential, 'resourceModel' | 'resourceId'>,
): Promise<LoadedCredentialResource> => {
  if (credential.resourceModel === 'Integration') {
    const integration = await db.integration.findUniqueOrThrow({
      where: { id: credential.resourceId },
    });
    return {
      model: 'Integration',
      row: integration,
      enabled: integration.enabled,
      autoRenew: integration.autoRenew,
      renewalOwner: integration.provider ? { provider: integration.provider } : null,
    };
  }
  const family = await db.integrationFamily.findUniqueOrThrow({
    where: { id: credential.resourceId },
  });
  const autoRenewCount = await db.integration.count({
    where: { integrationFamilyId: family.id, enabled: true, autoRenew: true },
  });
  return {
    model: 'IntegrationFamily',
    row: family,
    enabled: true,
    autoRenew: autoRenewCount > 0,
    renewalOwner: { integrationFamily: family.key },
  };
};
