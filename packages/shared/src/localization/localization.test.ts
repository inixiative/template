/**
 * @atlas
 * @kind test
 * @partOf primitive:shared
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import {
  defineLocalization,
  localizationSchema,
  localizedContentSchema,
  makeMessageFormatter,
  resolveLocalization,
} from '@template/shared/localization';

const block = defineLocalization({
  id: 'directory.search',
  locales: {
    en: {
      search: { label: 'Search', placeholder: 'Enter a name', hint: 'Optional' },
      submit: 'Go',
    },
    fr: { search: { label: 'Chercher', placeholder: 'Saisir un nom' } },
    'fr-CA': { search: { placeholder: 'Entrer un nom' } },
    id: { submit: 'Cari' },
    'en-GB': { search: { hint: '' } },
  },
});

describe('localization', () => {
  it('resolves at each leaf, canonicalizes requests and keeps independent siblings', () => {
    const copy = resolveLocalization(block, 'fr-ca-u-nu-latn');
    expect(copy.search).toEqual({
      label: 'Chercher',
      placeholder: 'Entrer un nom',
      hint: 'Optional',
    });
    expect(copy.submit).toBe('Go');
    expect(resolveLocalization(block, 'en-GB').search.hint).toBe('');
    expect(resolveLocalization(block, 'id').submit).toBe('Cari');
    expect(block.locales.en.search.placeholder).toBe('Enter a name');
  });

  it('returns the original English tree for missing, unsupported or malformed preferences', () => {
    for (const locale of [undefined, 'de', 'fr__CA', 'en-US']) {
      expect(resolveLocalization(block, locale)).toBe(block.locales.en);
    }
  });

  it('round trips a backend block without mutating or globally replacing app copy', () => {
    const payload = JSON.parse(JSON.stringify(block));
    payload.locales.en.submit = 'Find members';
    const content = localizationSchema.parse(payload);
    expect(resolveLocalization(content, 'fr-CA')).toMatchObject({
      submit: 'Find members',
      search: { label: 'Chercher' },
    });
    expect(resolveLocalization(block).submit).toBe('Go');
  });

  it('rejects missing English, non-text values, mismatched keys or shape and noncanonical tags', () => {
    for (const locales of [
      { fr: {} },
      { en: { label: 1 } },
      { en: { label: 'Search' }, fr: { unknown: 'x' } },
      { en: { field: { label: 'Name' } }, fr: { field: 'x' } },
      { en: {}, 'fr-ca': {} },
    ])
      expect(localizationSchema.safeParse({ id: 'directory.search', locales }).success).toBe(false);
    expect(localizationSchema.safeParse({ id: ' ', locales: block.locales }).success).toBe(false);
    expect(localizationSchema.safeParse({ id: ' ui.space', locales: block.locales }).success).toBe(
      false,
    );
  });

  it('distinguishes literal backend text from invalid templates and changed parameters', () => {
    const literal = { id: 'note', locales: { en: { text: 'Type {' } } };
    expect(localizedContentSchema.parse(literal)).toEqual(literal);
    expect(localizationSchema.safeParse(literal).success).toBe(false);
    for (const range of ['{de', '{de}', '{from, number}', 'omitted']) {
      const locales = { en: { page: { range: '{from}' } }, fr: { page: { range } } };
      expect(localizationSchema.safeParse({ id: 'pager', locales }).success).toBe(false);
    }
    expect(
      localizationSchema.safeParse({
        id: 'pager',
        locales: { en: { range: '{from}–{to}' }, fr: { range: '{to} à {from}' } },
      }).success,
    ).toBe(true);
  });

  it('identifies the exact message with a mismatched argument', () => {
    const result = localizationSchema.safeParse({
      id: 'pager',
      locales: {
        en: { page: { number: 'Page {page, number}' } },
        fr: { page: { number: 'Page {index, number}' } },
      },
    });
    expect(result.error?.issues[0].path).toEqual(['locales', 'fr', 'page', 'number']);
  });

  it('formats numbers and leaves text escaping to React', () => {
    const label = makeMessageFormatter('{total, number} results for {name}');
    expect(label({ name: 'A&B', total: 12345 })).toBe('12,345 results for A&B');
  });

  it('reports conflicting argument types as validation failures in either language', () => {
    const conflicting = { label: '{x} {x, number}' };
    for (const locales of [{ en: conflicting }, { en: { label: '{x}' }, fr: conflicting }]) {
      const block = { id: 'conflict', locales };
      expect(localizationSchema.safeParse(block).success).toBe(false);
      expect(localizedContentSchema.safeParse(block).success).toBe(true);
    }
  });

  it('supports named parameters and ICU plurals as plain text', () => {
    const count = makeMessageFormatter('{name}: {n, plural, one {# member} other {# members}}');
    expect(count({ name: '<Admin>', n: 1 })).toBe('<Admin>: 1 member');
    expect(count({ name: 'Team', n: 2 })).toBe('Team: 2 members');
  });
});
