/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { Select } from '@template/ui/components/primitives/Select';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

const options = [
  { value: 'all', label: 'all' },
  { value: 'any', label: 'any' },
];

describe('Select', () => {
  test('shows the placeholder while no value is chosen', () => {
    render(
      <Select
        aria-label="Match"
        options={options}
        value=""
        onChange={() => {}}
        placeholder="match"
      />,
    );
    const select = screen.getByLabelText('Match') as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(select.selectedOptions[0]?.textContent).toBe('match');
  });

  test('emits the picked value', () => {
    const onChange = mock((_value: string) => {});
    render(
      <Select
        aria-label="Match"
        options={options}
        value="all"
        onChange={onChange}
        placeholder="match"
      />,
    );
    fireEvent.change(screen.getByLabelText('Match'), { target: { value: 'any' } });
    expect(onChange).toHaveBeenCalledWith('any');
  });
});
