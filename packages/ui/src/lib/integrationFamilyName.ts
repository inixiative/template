/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { integrationFamilyDefinition } from '@inixiative/integrations/catalog/integrationFamilyDefinition';
import type { IntegrationFamilyKey } from '@template/db';

export const integrationFamilyName = (key: IntegrationFamilyKey) =>
  integrationFamilyDefinition(key)?.name ?? key;
