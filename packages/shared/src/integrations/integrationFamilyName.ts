/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { integrationFamilyDefinition } from '@inixiative/integrations/catalog/integrationFamilyDefinition';
import type { IntegrationFamilyKey } from '@template/db/generated/client/enums';

export const integrationFamilyName = (key: IntegrationFamilyKey) =>
  integrationFamilyDefinition(key)?.name ?? key;
