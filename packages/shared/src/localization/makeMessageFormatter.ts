/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { IntlMessageFormat } from 'intl-messageformat';
export const makeMessageFormatter = (message: string, locale = 'en') => {
  const formatter = new IntlMessageFormat(message, locale, undefined, { ignoreTag: true });
  return (values: Record<string, string | number>) => {
    const result = formatter.format<string>(values);
    return Array.isArray(result) ? result.join('') : result;
  };
};
