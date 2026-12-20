/**
 * @atlas
 * @kind handler
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { integrationBaseUrlSchema } from '@inixiative/integrations/resources/integrationBaseUrlSchema';
import { DbAction, type HookOptions, HookTiming, registerDbHook } from '@template/db';
import { castArray, get, isPlainObject, set } from 'lodash-es';
import {
  type HookRow,
  rowsBeingWritten,
  UPDATE_AND_UPSERT_ACTIONS,
  WRITE_ACTIONS,
} from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';
import { validateWebhookUrl } from '#/lib/webhooks/validators/validateWebhookUrl';

const URL_PATH = 'configuration.url';

const storedUrl = (row: unknown) => integrationBaseUrlSchema.safeParse(get(row, URL_PATH)).data;

const storeCheckedUrl = (row: HookRow) => {
  const url = get(row, URL_PATH);
  if (url === undefined || url === null) return;
  const stored = storedUrl(row);
  if (!stored) throw makeError({ status: 422, message: 'Integration URL is not a valid base URL' });
  validateWebhookUrl(stored, { label: 'Integration URL' });
  set(row, URL_PATH, stored);
};

const updateOf = ({ action, args }: HookOptions): unknown => {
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
      for (const row of rowsBeingWritten(options)) storeCheckedUrl(row);

      if (!UPDATE_AND_UPSERT_ACTIONS.includes(options.action)) return;
      const update = updateOf(options);
      if (!isPlainObject(update) || get(update, 'configuration') === undefined) return;
      for (const previous of castArray(options.previous ?? [])) {
        const previousUrl = storedUrl(previous);
        if (previousUrl && storedUrl(update) !== previousUrl)
          throw makeError({
            status: 422,
            message: 'Integration URL cannot change once set',
          });
      }
    },
  );
};
