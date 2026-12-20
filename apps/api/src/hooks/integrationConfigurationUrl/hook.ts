/**
 * @atlas
 * @kind hook
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { integrationBaseUrlSchema } from '@inixiative/integrations/resources/integrationBaseUrlSchema';
import { HookTiming, registerDbHook } from '@template/db';
import { get, set } from 'lodash-es';
import { type HookRow, rowsBeingWritten, WRITE_ACTIONS } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';
import { validatePublicUrl } from '#/lib/publicUrl/validatePublicUrl';

const configurationUrlPath = 'configuration.url';

const replaceConfigurationUrlWithValidatedBaseUrl = (row: HookRow) => {
  const url = get(row, configurationUrlPath);
  if (url === undefined || url === null) return;
  const parsed = integrationBaseUrlSchema.safeParse(url);
  if (!parsed.success)
    throw makeError({ status: 422, message: 'Integration URL is not a valid base URL' });
  validatePublicUrl(parsed.data, { label: 'Integration URL' });
  set(row, configurationUrlPath, parsed.data);
};

export const registerIntegrationConfigurationUrlHook = () => {
  registerDbHook(
    'integrationConfigurationUrl',
    'Integration',
    HookTiming.before,
    WRITE_ACTIONS,
    async (options) => {
      for (const row of rowsBeingWritten(options)) replaceConfigurationUrlWithValidatedBaseUrl(row);
    },
  );
};
