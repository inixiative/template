/**
 * @atlas
 * @kind validator
 * @partOf feature:integrations
 * @uses primitive:errors
 */
import type { Integration } from '@template/db/generated/client/client';
import { makeError } from '#/lib/errors';

export const validateIntegrationFamilyChoice = (
  row: Partial<Pick<Integration, 'provider' | 'integrationFamilyId'>>,
) => {
  if (row.provider && row.integrationFamilyId)
    throw makeError({
      status: 422,
      message:
        'A catalog provider joins the integration family the catalog names; only a custom integration chooses its integrationFamilyId',
    });
};
