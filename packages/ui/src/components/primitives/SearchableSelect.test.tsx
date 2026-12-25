/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { SearchableSelect } from '@template/ui/components/primitives/SearchableSelect';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

const people = [
  { value: 'ada', label: 'Ada Lovelace' },
  { value: 'alan', label: 'Alan Turing' },
  { value: 'grace', label: 'Grace Hopper' },
];

const Harness = ({
  onChange,
  onSearch,
  options = people,
}: {
  onChange?: (value: string) => void;
  onSearch?: (query: string) => void;
  options?: { value: string; label: string; group?: string; icon?: string }[];
}) => {
  const [value, setValue] = useState('');
  return (
    <SearchableSelect
      aria-label="Person"
      options={options}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
      onSearch={onSearch}
      placeholder="Choose a person"
    />
  );
};

const openPopover = async () => {
  fireEvent.click(screen.getByRole('combobox', { name: 'Person' }));
  return waitFor(() => screen.getByPlaceholderText('Search…'));
};

afterEach(cleanup);

describe('SearchableSelect', () => {
  test('filters options locally by label and selects one', async () => {
    const onChange = mock((_value: string) => {});
    render(<Harness onChange={onChange} />);

    const search = await openPopover();
    fireEvent.change(search, { target: { value: 'gra' } });

    await waitFor(() => expect(screen.queryByText('Ada Lovelace')).toBeNull());
    fireEvent.click(screen.getByText('Grace Hopper'));

    expect(onChange).toHaveBeenCalledWith('grace');
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Person' }).textContent).toContain(
        'Grace Hopper',
      ),
    );
  });

  test('shows the empty state when nothing matches', async () => {
    render(<Harness />);
    const search = await openPopover();
    fireEvent.change(search, { target: { value: 'zzz' } });
    await waitFor(() => screen.getByText('No results found.'));
  });

  test('delegates search to onSearch without filtering locally', async () => {
    const onSearch = mock((_query: string) => {});
    render(<Harness onSearch={onSearch} />);

    const search = await openPopover();
    fireEvent.change(search, { target: { value: 'gra' } });

    await act(() => new Promise((resolve) => setTimeout(resolve, 350)));
    expect(onSearch).toHaveBeenLastCalledWith('gra');
    expect(screen.getByText('Ada Lovelace')).toBeTruthy();
  });

  test('offers nothing to pick until the typed search is requested', async () => {
    const onChange = mock((_value: string) => {});
    const Remote = () => {
      const [search, setSearch] = useState('');
      return (
        <Harness
          options={people.filter(({ label }) => label.toLowerCase().includes(search))}
          onSearch={setSearch}
          onChange={onChange}
        />
      );
    };
    render(<Remote />);
    const search = await openPopover();
    fireEvent.change(search, { target: { value: 'gra' } });
    await waitFor(() => expect(screen.queryByRole('option')).toBeNull());
    fireEvent.keyDown(search, { key: 'Enter' });

    await waitFor(() => screen.getByText('Grace Hopper'));
    expect(screen.queryByText('Ada Lovelace')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();

    await waitFor(() =>
      expect(screen.getByRole('option').hasAttribute('data-active-item')).toBe(true),
    );
    fireEvent.keyDown(search, { key: 'Enter' });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('grace'));
  });

  test('shows the status under the options, and in place of the empty text', async () => {
    const page = (options: typeof people) => (
      <SearchableSelect
        aria-label="Person"
        options={options}
        value=""
        onChange={() => {}}
        statusText="Showing 3 of 143"
      />
    );
    const { rerender } = render(page(people));
    await openPopover();
    expect(screen.getByText('Showing 3 of 143')).toBeTruthy();
    expect(screen.getByText('Ada Lovelace')).toBeTruthy();

    rerender(page([]));
    expect(screen.getByText('Showing 3 of 143')).toBeTruthy();
    expect(screen.queryByText('No results found.')).toBeNull();
  });

  test('keeps the selected label when server results no longer include it', async () => {
    const { rerender } = render(<Harness onSearch={() => {}} />);
    await openPopover();
    fireEvent.click(screen.getByText('Alan Turing'));

    rerender(<Harness onSearch={() => {}} options={people.slice(0, 1)} />);

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Person' }).textContent).toContain('Alan Turing'),
    );
  });

  test('keeps the selected label when picking replaces the results immediately', async () => {
    const Remote = () => {
      const [value, setValue] = useState('');
      return (
        <SearchableSelect
          aria-label="Person"
          options={value ? [] : people}
          value={value}
          onChange={setValue}
          onSearch={() => {}}
        />
      );
    };
    render(<Remote />);
    await openPopover();
    fireEvent.click(screen.getByText('Alan Turing'));
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Person' }).textContent).toBe('Alan Turing'),
    );
  });

  test('retains only selected labels across pages, in value order, until cleared', () => {
    const onChange = mock((_values: string[]) => {});
    const page = (value: string[], options: typeof people) => (
      <SearchableSelect
        multiple
        aria-label="Person"
        options={options}
        value={value}
        onSearch={() => {}}
        onChange={onChange}
      />
    );
    const { rerender } = render(page(['ada'], people.slice(0, 2)));
    const label = () => screen.getByRole('combobox', { name: 'Person' }).textContent;
    rerender(page(['grace', 'ada'], people.slice(2)));
    expect(label()).toBe('Grace Hopper, Ada Lovelace');
    rerender(page(['ada'], [{ value: 'ada', label: 'Ada' }]));
    rerender(page(['ada', 'alan', 'grace'], []));
    expect(label()).toBe('Ada');
    rerender(page([], []));
    rerender(page(['ada'], []));
    expect(label()).toBe('Select…');
    expect(onChange).not.toHaveBeenCalled();
  });

  test('keeps the picked label when a controlled parent accepts on a later render', async () => {
    const onChange = mock((_value: string) => {});
    const page = (value: string, options: typeof people) => (
      <SearchableSelect
        aria-label="Person"
        value={value}
        options={options}
        onChange={onChange}
        onSearch={() => {}}
      />
    );
    const { rerender } = render(page('ada', people));
    const label = () => screen.getByRole('combobox', { name: 'Person' }).textContent;
    await openPopover();
    fireEvent.click(screen.getByText('Alan Turing'));
    expect(onChange).toHaveBeenCalledWith('alan');
    rerender(page('ada', []));
    expect(label()).toBe('Ada Lovelace');
    rerender(page('alan', []));
    expect(label()).toBe('Alan Turing');
    rerender(page('', []));
    rerender(page('alan', []));
    expect(label()).toBe('Select…');
  });

  test('keeps the old label if a controlled parent declines a new pick', async () => {
    const onChange = mock((_value: string) => {});
    const page = (options: typeof people) => (
      <SearchableSelect
        aria-label="Person"
        value="ada"
        options={options}
        onChange={onChange}
        onSearch={() => {}}
      />
    );
    const { rerender } = render(page(people));
    rerender(page(people.slice(1)));
    await openPopover();
    fireEvent.click(screen.getByText('Grace Hopper'));
    expect(onChange).toHaveBeenCalledWith('grace');
    expect(screen.getByRole('combobox', { name: 'Person' }).textContent).toBe('Ada Lovelace');
  });

  test('draws grouped options under their group label and searches the group name', async () => {
    render(
      <Harness
        options={[
          { value: 'ada', label: 'Ada Lovelace', group: 'Mathematicians' },
          { value: 'grace', label: 'Grace Hopper', group: 'Engineers' },
        ]}
      />,
    );
    const search = await openPopover();
    expect(screen.getByText('Mathematicians')).toBeTruthy();
    expect(screen.getByText('Engineers')).toBeTruthy();

    fireEvent.change(search, { target: { value: 'engin' } });
    await waitFor(() => expect(screen.queryByText('Ada Lovelace')).toBeNull());
    expect(screen.getByText('Grace Hopper')).toBeTruthy();
  });

  test('shows an option icon in the list and on the trigger once selected', async () => {
    render(<Harness options={[{ value: 'ada', label: 'Ada Lovelace', icon: '★' }]} />);
    await openPopover();
    fireEvent.click(screen.getByText('Ada Lovelace'));
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Person' }).textContent).toBe('★Ada Lovelace'),
    );
  });

  test('selects several values when multiple', async () => {
    const onChange = mock((_value: string[]) => {});
    const MultipleHarness = () => {
      const [value, setValue] = useState<string[]>([]);
      return (
        <SearchableSelect
          multiple
          aria-label="Person"
          options={people}
          value={value}
          onChange={(next) => {
            setValue(next);
            onChange(next);
          }}
        />
      );
    };
    render(<MultipleHarness />);
    await openPopover();
    fireEvent.click(screen.getByText('Ada Lovelace'));
    fireEvent.click(screen.getByText('Grace Hopper'));

    expect(onChange).toHaveBeenLastCalledWith(['ada', 'grace']);
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Person' }).textContent).toContain(
        'Ada Lovelace, Grace Hopper',
      ),
    );
  });
});
