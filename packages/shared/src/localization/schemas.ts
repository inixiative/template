/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses primitive:shared
 */
import { isStructurallySame, parse } from '@formatjs/icu-messageformat-parser';
import { canonicalLocale } from '@template/shared/localization/canonicalLocale';
import type { Messages } from '@template/shared/localization/types';
import { z } from 'zod';

const messages: z.ZodType<Messages> = z.lazy(() =>
  z.record(z.string().min(1), z.union([z.string(), messages])),
);

const block = z.strictObject({
  id: z
    .string()
    .min(1)
    .refine((id) => id === id.trim()),
  locales: z.object({ en: messages }).catchall(messages),
});

const matchingParameters = (english: string, translation: string) => {
  try {
    const source = parse(english, { ignoreTag: true });
    const target = parse(translation, { ignoreTag: true });
    return isStructurallySame(source, target).success;
  } catch {
    return false;
  }
};

type Format = 'literal' | 'icu';

const validateMessages = (
  english: Messages,
  translation: Messages,
  format: Format,
  path: string[],
  ctx: z.RefinementCtx,
) => {
  for (const [key, value] of Object.entries(translation)) {
    const original = Object.hasOwn(english, key) ? english[key] : undefined;
    const location = [...path, key];
    if (typeof original === 'object' && typeof value === 'object') {
      validateMessages(original, value, format, location, ctx);
      continue;
    }
    if (typeof original !== 'string' || typeof value !== 'string') {
      ctx.addIssue({
        code: 'custom',
        path: location,
        message: 'Expected the same key and shape as English.',
      });
      continue;
    }
    if (format === 'icu' && !matchingParameters(original, value)) {
      ctx.addIssue({
        code: 'custom',
        path: location,
        message: 'Expected a valid ICU message with the same parameters as English.',
      });
    }
  }
};

const messageBlock = (format: Format) =>
  block.superRefine(({ locales }, ctx) => {
    for (const [tag, content] of Object.entries(locales)) {
      if (canonicalLocale(tag) !== tag) {
        ctx.addIssue({
          code: 'custom',
          path: ['locales', tag],
          message: 'Expected a canonical locale tag.',
        });
        continue;
      }
      validateMessages(locales.en, content, format, ['locales', tag], ctx);
    }
  });

export const localizedContentSchema = messageBlock('literal');
export const localizationSchema = messageBlock('icu');
