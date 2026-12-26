/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses primitive:shared
 */
import { canonicalLocale } from '@template/shared/localization/canonicalLocale';
import type { Localization, Messages, Resolved } from '@template/shared/localization/types';
import { merge } from 'es-toolkit';

const localeChain = (locale: string) => {
  if (locale === 'en') return [];
  const parts = canonicalLocale(locale)?.split('-') ?? [];
  return parts.map((_, index) => parts.slice(0, index + 1).join('-'));
};

export const resolveLocalization = <T extends Messages>(
  { locales }: Localization<T>,
  locale = 'en',
): Resolved<T> => {
  const english: Messages = locales.en;
  const overrides = localeChain(locale).filter(
    (tag) => tag !== 'en' && Object.hasOwn(locales, tag),
  );
  if (!overrides.length) return english as Resolved<T>;

  const result = structuredClone(english);
  for (const tag of overrides) merge(result, locales[tag]);
  return result as Resolved<T>;
};
