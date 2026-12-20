/**
 * @atlas
 * @kind hook
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { integrationBaseUrlSchema } from '@inixiative/integrations/resources/integrationBaseUrlSchema';
import {
  applyWriteDataOverPreviousRow,
  DbAction,
  type HookOptions,
  HookTiming,
  registerDbHook,
} from '@template/db';
import { castArray, get, isPlainObject, set } from 'lodash-es';
import {
  type HookRow,
  rowsBeingWritten,
  UPDATE_AND_UPSERT_ACTIONS,
  WRITE_ACTIONS,
} from '#/hooks/shared/hookRows';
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

const updateDataOf = ({ action, args }: HookOptions): unknown => {
  const { data, update } = (args ?? {}) as { data?: unknown; update?: unknown };
  return action === DbAction.upsert ? update : data;
};

export const registerIntegrationConfigurationUrlHook = () => {
  registerDbHook(
    'integrationConfigurationUrl',
    'Integration',
    HookTiming.before,
    WRITE_ACTIONS,
    async (options) => {
      for (const row of rowsBeingWritten(options)) replaceConfigurationUrlWithValidatedBaseUrl(row);

      if (!UPDATE_AND_UPSERT_ACTIONS.includes(options.action)) return;
      const updateData = updateDataOf(options);
      if (!isPlainObject(updateData)) return;
      for (const previous of castArray(options.previous ?? []) as HookRow[]) {
        const previousUrl = get(previous, configurationUrlPath);
        if (!previousUrl) continue;
        const updated = applyWriteDataOverPreviousRow(previous, updateData as HookRow, {
          model: 'Integration',
        });
        if (get(updated, configurationUrlPath) !== previousUrl)
          throw makeError({ status: 422, message: 'Integration URL cannot change once set' });
      }
    },
  );
};
