/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import { optionsInAlphabeticalOrder } from '@template/ui/lib/rules/optionsInAlphabeticalOrder';

describe('optionsInAlphabeticalOrder', () => {
  test('sorts by label, case-insensitively, without mutating the input', () => {
    const options = [{ label: 'zebra' }, { label: 'Apple' }, { label: 'mango' }];
    expect(optionsInAlphabeticalOrder(options).map((option) => option.label)).toEqual([
      'Apple',
      'mango',
      'zebra',
    ]);
    expect(options.map((option) => option.label)).toEqual(['zebra', 'Apple', 'mango']);
  });

  test('sorts number-like labels naturally', () => {
    const options = [{ label: '10' }, { label: '2' }, { label: '21-40%' }, { label: '0-20%' }];
    expect(optionsInAlphabeticalOrder(options).map((option) => option.label)).toEqual([
      '0-20%',
      '2',
      '10',
      '21-40%',
    ]);
  });

  test('sorts sections first, then labels within each, ungrouped first', () => {
    const options = [
      { label: 'Beta', group: 'Two' },
      { label: 'Delta' },
      { label: 'Alpha', group: 'Two' },
      { label: 'Gamma', group: 'One' },
      { label: 'Charlie' },
    ];
    expect(optionsInAlphabeticalOrder(options).map((option) => option.label)).toEqual([
      'Charlie',
      'Delta',
      'Gamma',
      'Alpha',
      'Beta',
    ]);
  });
});
