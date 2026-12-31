/**
 * @atlas
 * @kind utils
 * @partOf feature:credentials
 * @uses none
 */
import type { CredentialResourceModel } from '@template/db/generated/client/enums';

export type CredentialResource = { resourceModel: CredentialResourceModel; resourceId: string };

export const credentialResourceColumns = ({ resourceModel, resourceId }: CredentialResource) => ({
  resourceModel,
  resourceId,
  ...(resourceModel === 'Integration'
    ? { resourceIntegrationId: resourceId }
    : { resourceIntegrationFamilyId: resourceId }),
});
