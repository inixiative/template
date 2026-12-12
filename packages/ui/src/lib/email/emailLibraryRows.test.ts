/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import type { EmailTemplateListRow } from '@template/ui/lib/email/emailTemplateListRow';
import { filterEmailLibraryRows } from '@template/ui/lib/email/filterEmailLibraryRows';
import { groupEmailLibraryRowsByOwnership } from '@template/ui/lib/email/groupEmailLibraryRowsByOwnership';

const row = (overrides: Partial<EmailTemplateListRow>): EmailTemplateListRow =>
  ({
    id: 'id-1',
    slug: 'welcome',
    name: 'Welcome',
    locale: 'en',
    ownership: 'own',
    ...overrides,
  }) as EmailTemplateListRow;

describe('filterEmailLibraryRows', () => {
  const rows = [
    row({ id: 'a', slug: 'welcome-email', name: 'Welcome' }),
    row({ id: 'b', slug: 'password-reset', name: 'Password reset' }),
  ];

  it('returns every row when the search is blank or whitespace', () => {
    expect(filterEmailLibraryRows(rows, '')).toHaveLength(2);
    expect(filterEmailLibraryRows(rows, '   ')).toHaveLength(2);
  });

  it('matches on the label, case-insensitively', () => {
    expect(filterEmailLibraryRows(rows, 'WELC').map((r) => r.id)).toEqual(['a']);
  });

  it('matches on the slug', () => {
    expect(filterEmailLibraryRows(rows, 'password-re').map((r) => r.id)).toEqual(['b']);
  });

  it('does not treat the default locale as a search term', () => {
    const mixed = [
      row({ id: 'en-row', slug: 'engagement', name: 'Engagement', locale: 'en' }),
      row({ id: 'other', slug: 'password-reset', name: 'Password reset', locale: 'en' }),
    ];

    expect(filterEmailLibraryRows(mixed, 'en').map((r) => r.id)).toEqual(['en-row']);
  });

  it('still matches a non-default locale', () => {
    const french = [row({ id: 'fr-row', slug: 'welcome', name: 'Welcome', locale: 'fr' })];

    expect(filterEmailLibraryRows(french, 'fr').map((r) => r.id)).toEqual(['fr-row']);
  });

  it('returns nothing when the needle matches neither', () => {
    expect(filterEmailLibraryRows(rows, 'invoice')).toEqual([]);
  });
});

describe('groupEmailLibraryRowsByOwnership', () => {
  it('splits the rows by ownership, keeping server order within each group', () => {
    const groups = groupEmailLibraryRowsByOwnership([
      row({ id: 'a', ownership: 'own' }),
      row({ id: 'newer', ownership: 'inherited' }),
      row({ id: 'c', ownership: 'own' }),
      row({ id: 'older', ownership: 'inherited' }),
    ]);

    expect(groups.own.map((r) => r.id)).toEqual(['a', 'c']);
    expect(groups.inherited.map((r) => r.id)).toEqual(['newer', 'older']);
  });

  it('yields empty groups rather than undefined when a group is empty', () => {
    expect(groupEmailLibraryRowsByOwnership([])).toEqual({ own: [], inherited: [] });
  });

  it('surfaces a row carrying an unexpected ownership instead of dropping it', () => {
    const groups = groupEmailLibraryRowsByOwnership([
      row({ id: 'bogus', ownership: undefined as unknown as EmailTemplateListRow['ownership'] }),
    ]);

    expect(groups.inherited.map((r) => r.id)).toEqual(['bogus']);
  });
});
