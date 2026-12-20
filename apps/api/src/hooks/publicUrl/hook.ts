/**
 * @atlas
 * @kind hook
 * @partOf feature:webhooks, feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { applyWriteDataOverPreviousRow, HookTiming, registerDbHook } from '@template/db';
import { get, set } from 'lodash-es';
import { z } from 'zod';
import { type PublicUrlPath, PublicUrlRegistry } from '#/hooks/publicUrl/registry';
import { rowsBeingWritten, WRITE_ACTIONS } from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';
import { validatePublicUrl } from '#/lib/publicUrl/validatePublicUrl';

const urlAsStoredOrThrow = (
  url: unknown,
  { label, urlSchema = z.string() }: PublicUrlPath,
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
    Object.keys(PublicUrlRegistry),
    HookTiming.before,
    WRITE_ACTIONS,
    async (options) => {
      const publicUrlPaths = PublicUrlRegistry[options.model] ?? [];
      for (const row of rowsBeingWritten(options)) {
        const written = applyWriteDataOverPreviousRow(undefined, row, { model: options.model });
        for (const publicUrlPath of publicUrlPaths) {
          const url = get(written, publicUrlPath.path);
          if (url === undefined || url === null) continue;
          const stored = urlAsStoredOrThrow(url, publicUrlPath);
          validatePublicUrl(stored, { label: publicUrlPath.label });
          if (stored !== url) set(row, publicUrlPath.path, stored);
        }
      }
    },
  );
};
