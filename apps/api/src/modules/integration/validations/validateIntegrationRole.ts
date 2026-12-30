/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations
 * @uses primitive:authz
 */
import { type HydratedRecord, hydrate, pseudoRecord } from '@template/db';
import type { Permix } from '@template/permissions';
import { check } from '@template/permissions/rebac';
import { integrationRoleWrite } from '@template/permissions/rebac/rebacSchemaRules';
import { makeError } from '#/lib/errors';
import { validateFullGrant } from '#/lib/permissions/validateFullGrant';

export const validateIntegrationRole = async (
  writer: Permix,
  integration: Record<string, unknown>,
): Promise<HydratedRecord> => {
  const candidate =
    typeof integration.id === 'string' && integration.id.length > 0
      ? integration
      : pseudoRecord('Integration', integration);
  const record = await hydrate('integration', candidate);
  if (integration.full) validateFullGrant(writer, 'integration', record);
  else if (!check(writer, 'integration', record, integrationRoleWrite))
    throw makeError({ status: 403, message: 'Access denied' });
  return record;
};
