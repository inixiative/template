/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */

import { canonicalLocale } from '@template/shared/localization/canonicalLocale';
import type { Localization, Messages, Resolved } from '@template/shared/localization/types';
import { mapValues } from 'es-toolkit';

const overlay = (base: Messages, patch: Messages): Messages =>
  mapValues(base, (value, key) => {
    if (!Object.hasOwn(patch, key)) return value;
    const next = patch[key];
    if (typeof value === 'object' && typeof next === 'object') return overlay(value, next);
    return next;
  });

export const resolveLocalization = <T extends Messages>(
  block: Localization<T>,
  locale = 'en',
): Resolved<T> => {
  const { locales } = block;
  let result: Messages = locales.en;
  if (locale !== 'en') {
    const parts = canonicalLocale(locale)?.split('-') ?? [];
    for (let i = 1; i <= parts.length; i++) {
      const tag = parts.slice(0, i).join('-');
      if (tag === 'en' || !Object.hasOwn(locales, tag)) continue;
      result = overlay(result, locales[tag] as Messages);
    }
  }
  return result as Resolved<T>;
};
