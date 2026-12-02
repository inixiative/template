/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { type EmailLibraryRow, emailLibraryRow } from '@template/ui/lib/email/emailLibraryRow';
import type { EmailTemplateListRow } from '@template/ui/lib/email/emailTemplateListRow';
import { filterEmailLibraryRows } from '@template/ui/lib/email/filterEmailLibraryRows';
import { groupEmailLibraryRowsByTier } from '@template/ui/lib/email/groupEmailLibraryRowsByTier';

const row = (overrides: Partial<EmailLibraryRow>): EmailLibraryRow => ({
  id: 'id-1',
  slug: 'welcome',
  label: 'Welcome',
  locale: 'en',
  tier: 'own',
  ...overrides,
});

describe('emailLibraryRow', () => {
  it('labels a template by its name and carries the tier through', () => {
    const template = {
      id: 'tpl-1',
      slug: 'welcome',
      name: 'Welcome email',
      locale: 'fr',
      tier: 'inherited',
    } as EmailTemplateListRow;

    expect(emailLibraryRow(template)).toEqual({
      id: 'tpl-1',
      slug: 'welcome',
      label: 'Welcome email',
      locale: 'fr',
      tier: 'inherited',
    });
  });
});

describe('filterEmailLibraryRows', () => {
  const rows = [
    row({ id: 'a', slug: 'welcome-email', label: 'Welcome' }),
    row({ id: 'b', slug: 'password-reset', label: 'Password reset' }),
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
      row({ id: 'en-row', slug: 'engagement', label: 'Engagement', locale: 'en' }),
      row({ id: 'other', slug: 'password-reset', label: 'Password reset', locale: 'en' }),
    ];

    expect(filterEmailLibraryRows(mixed, 'en').map((r) => r.id)).toEqual(['en-row']);
  });

  it('still matches a non-default locale', () => {
    const french = [row({ id: 'fr-row', slug: 'welcome', label: 'Welcome', locale: 'fr' })];

    expect(filterEmailLibraryRows(french, 'fr').map((r) => r.id)).toEqual(['fr-row']);
  });

  it('returns nothing when the needle matches neither', () => {
    expect(filterEmailLibraryRows(rows, 'invoice')).toEqual([]);
  });
});

describe('groupEmailLibraryRowsByTier', () => {
  it('splits the rows by tier, keeping server order within each group', () => {
    const groups = groupEmailLibraryRowsByTier([
      row({ id: 'a', tier: 'own' }),
      row({ id: 'newer', tier: 'inherited' }),
      row({ id: 'c', tier: 'own' }),
      row({ id: 'older', tier: 'inherited' }),
    ]);

    expect(groups.own.map((r) => r.id)).toEqual(['a', 'c']);
    expect(groups.inherited.map((r) => r.id)).toEqual(['newer', 'older']);
  });

  it('yields empty groups rather than undefined when a tier is absent', () => {
    expect(groupEmailLibraryRowsByTier([])).toEqual({ own: [], inherited: [] });
  });

  it('surfaces a row carrying an unexpected tier instead of dropping it', () => {
    const groups = groupEmailLibraryRowsByTier([
      row({ id: 'bogus', tier: undefined as unknown as EmailLibraryRow['tier'] }),
    ]);

    expect(groups.inherited.map((r) => r.id)).toEqual(['bogus']);
  });
});
