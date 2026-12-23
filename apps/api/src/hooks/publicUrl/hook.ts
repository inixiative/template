/**
 * @atlas
 * @kind hook
 * @partOf feature:webhooks, feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { readOwnPath } from '@inixiative/json-rules';
import { applyWriteDataOverPreviousRow, HookTiming, registerDbHook } from '@template/db';
import { setValueAtPath } from '@template/shared/utils/setValueAtPath';
import { z } from 'zod';
import { PUBLIC_URL_MODELS, type PublicUrlEntry } from '#/hooks/publicUrl/registry';
import { rowsBeingWritten, WRITE_ACTIONS } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';
import { validatePublicUrl } from '#/lib/publicUrl/validatePublicUrl';

const normalizePublicUrl = (
  url: unknown,
  { label, urlSchema = z.string() }: PublicUrlEntry,
): string => {
  const parsed = urlSchema.safeParse(url);
  if (!parsed.success)
    throw makeError({
      status: 422,
      message: `${label} is not valid: ${parsed.error.issues[0].message}`,
    });
  return parsed.data;
};

export const registerPublicUrlHook = () => {
  registerDbHook(
    'publicUrl',
    Object.keys(PUBLIC_URL_MODELS),
    HookTiming.before,
    WRITE_ACTIONS,
    async (options) => {
      const publicUrlEntries = PUBLIC_URL_MODELS[options.model] ?? [];
      for (const row of rowsBeingWritten(options)) {
        const projected = applyWriteDataOverPreviousRow(undefined, row, { model: options.model });
        for (const publicUrlEntry of publicUrlEntries) {
          const url = readOwnPath(projected, publicUrlEntry.path);
          if (url === undefined || url === null) continue;
          const stored = normalizePublicUrl(url, publicUrlEntry);
          validatePublicUrl(stored, { label: publicUrlEntry.label });
          if (stored !== url) setValueAtPath(row, publicUrlEntry.path, stored);
        }
      }
    },
  );
};
