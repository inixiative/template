/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { IntegrationFamilyKey } from '@template/db';
import { integrationFamilyName } from '@template/shared/integrations/integrationFamilyName';

export const integrationFamilyLabel = (family: { key: IntegrationFamilyKey; name: string }) => {
  const keyName = integrationFamilyName(family.key);
  return family.name === keyName ? family.name : `${family.name} (${keyName})`;
};
