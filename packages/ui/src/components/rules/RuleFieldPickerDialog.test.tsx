/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, test } from 'bun:test';
import type { Decoration } from '@inixiative/rules-builder';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RuleBuilder, type RuleBuilderValue } from '@template/ui/components/rules/RuleBuilder';
import { MEMBER_RULE_SOURCE } from '@template/ui/test/rules/memberRuleSource';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

afterEach(cleanup);

const renderPicker = (decoration: Decoration) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RuleBuilder
        source={MEMBER_RULE_SOURCE}
        decoration={decoration}
        sentence={{ before: 'Include members who match', after: 'of these:' }}
        defaultValue={{ all: [{ field: 'email', operator: 'isEmpty' }] } as RuleBuilderValue}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('email'));
  return waitFor(() => screen.getByLabelText('Search fields'));
};

describe('RuleFieldPickerDialog', () => {
  test('lists the root source and its fields, and searches across them', async () => {
    const search = await renderPicker({
      facets: [],
      labels: { models: { Member: { label: 'Member', icon: 'lucide:user' } } },
    } as unknown as Decoration);
    expect(screen.getByText('Data sources')).toBeTruthy();
    expect(screen.getAllByText('points').length).toBeGreaterThan(0);

    fireEvent.change(search, { target: { value: 'regi' } });
    await waitFor(() => expect(screen.queryByText('points')).toBeNull());
    expect(screen.getByText('region')).toBeTruthy();
  });

  test('falls back to the letter initial when no icon is declared', async () => {
    await renderPicker({ facets: [] } as unknown as Decoration);
    expect(screen.getAllByText('P').length).toBeGreaterThan(0);
  });
});
