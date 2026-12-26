/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { isStructurallySame, parse } from '@formatjs/icu-messageformat-parser';
import { canonicalLocale } from '@template/shared/localization/canonicalLocale';
import type { Messages } from '@template/shared/localization/types';
import { z } from 'zod';

const messages: z.ZodType<Messages> = z.lazy(() =>
  z.record(z.string().min(1), z.union([z.string(), messages])),
);

const compatibleTemplates = (english: string, translated: string) => {
  try {
    const source = parse(english, { ignoreTag: true });
    return (
      english === translated ||
      isStructurallySame(source, parse(translated, { ignoreTag: true })).success
    );
  } catch (error) {
    if (error instanceof SyntaxError) return false;
    throw error;
  }
};

const matchesEnglish = (english: Messages, patch: Messages, templates: boolean): boolean =>
  Object.entries(patch).every(([key, value]) => {
    if (!Object.hasOwn(english, key)) return false;
    const original = english[key];
    if (typeof value === 'string') {
      return typeof original === 'string' && (!templates || compatibleTemplates(original, value));
    }
    return typeof original === 'object' && matchesEnglish(original, value, templates);
  });

const blockSchema = (templates: boolean) =>
  z
    .strictObject({
      id: z
        .string()
        .min(1)
        .refine((id) => id === id.trim()),
      locales: z.object({ en: messages }).catchall(messages),
    })
    .superRefine(({ locales }, ctx) => {
      for (const [tag, content] of Object.entries(locales)) {
        if (canonicalLocale(tag) !== tag) {
          ctx.addIssue({
            code: 'custom',
            path: ['locales', tag],
            message: 'Expected a canonical locale tag.',
          });
          continue;
        }
        if (!matchesEnglish(locales.en, content, templates)) {
          ctx.addIssue({
            code: 'custom',
            path: ['locales', tag],
            message: templates
              ? 'Expected matching English keys and valid ICU messages with matching parameters.'
              : 'Expected a subset of the English message tree.',
          });
        }
      }
    });

export const localizedContentSchema = blockSchema(false);
export const localizationSchema = blockSchema(true);
