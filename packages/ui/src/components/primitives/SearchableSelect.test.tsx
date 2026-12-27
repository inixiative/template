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
  return waitFor(() => {
    const search = screen.getByPlaceholderText('Search…');
    expect(search.getAttribute('aria-label')).toBe('Search options');
    return search;
  });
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

  test('names and lists selected values the options do not hold, outside the wrapped list', async () => {
    const onChange = mock((_values: string[]) => {});
    render(
      <SearchableSelect
        multiple
        aria-label="Person"
        options={undefined}
        selectedOptions={people.slice(0, 1)}
        value={['ada']}
        onChange={onChange}
        wrapList={(list) => <div data-testid="wrapped">{list}</div>}
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Person' }).textContent).toBe('Ada Lovelace');
    const search = await openPopover();
    const ada = screen.getByRole('option', { name: 'Ada Lovelace' });
    expect(screen.getByTestId('wrapped').contains(ada)).toBe(false);
    expect(screen.getByTestId('wrapped').contains(search)).toBe(false);
    expect(screen.queryByText('No results found.')).toBeNull();

    fireEvent.click(ada);
    expect(onChange).toHaveBeenCalledWith([]);
  });

  test('puts selected values away as soon as a search is typed', async () => {
    render(
      <SearchableSelect
        multiple
        aria-label="Person"
        options={undefined}
        selectedOptions={people.slice(0, 1)}
        value={['ada']}
        onChange={() => {}}
        onSearch={() => {}}
      />,
    );
    const search = await openPopover();
    screen.getByRole('option', { name: 'Ada Lovelace' });
    fireEvent.change(search, { target: { value: 'g' } });
    await waitFor(() => expect(screen.queryByRole('option')).toBeNull());
  });

  test('names a single selected value without listing it, as it cannot be deselected', async () => {
    render(
      <SearchableSelect
        aria-label="Person"
        options={undefined}
        selectedOptions={people.slice(0, 1)}
        value="ada"
        onChange={() => {}}
      />,
    );
    await openPopover();
    expect(screen.getByRole('combobox', { name: 'Person' }).textContent).toBe('Ada Lovelace');
    expect(screen.queryByRole('option')).toBeNull();
  });

  test('returns focus to the search box when a control in the wrapped list is used', async () => {
    const Retry = () => {
      const [hasFailed, setHasFailed] = useState(true);
      return (
        <SearchableSelect
          aria-label="Person"
          options={hasFailed ? undefined : people}
          value=""
          onChange={() => {}}
          wrapList={(list) =>
            hasFailed ? (
              <>
                <p>Request 42</p>
                <button type="button" onClick={() => setHasFailed(false)}>
                  Try again
                </button>
              </>
            ) : (
              list
            )
          }
        />
      );
    };
    render(<Retry />);
    const search = await openPopover();
    const retry = screen.getByRole('button', { name: 'Try again' });
    retry.focus();
    fireEvent.click(screen.getByText('Request 42'));
    expect(document.activeElement).toBe(retry);
    fireEvent.click(retry);
    await waitFor(() => screen.getByRole('option', { name: 'Ada Lovelace' }));
    expect(document.activeElement).toBe(search);
  });

  test('clears the search at once when it closes', async () => {
    const onSearch = mock((_query: string) => {});
    render(<Harness onSearch={onSearch} />);
    fireEvent.change(await openPopover(), { target: { value: 'gra' } });
    await waitFor(() => expect(onSearch).toHaveBeenLastCalledWith('gra'));

    fireEvent.keyDown(screen.getByPlaceholderText('Search…'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByPlaceholderText('Search…')).toBeNull());
    expect(onSearch).toHaveBeenLastCalledWith('');
  });

  test('leaves Enter to an input method that is composing', async () => {
    const onChange = mock((_value: string) => {});
    render(<Harness onChange={onChange} />);
    const search = await openPopover();
    fireEvent.change(search, { target: { value: 'ada' } });
    await waitFor(() => expect(search.getAttribute('aria-activedescendant')).toBeTruthy());

    const isLeftToTheBrowser = fireEvent.keyDown(search, { key: 'Enter', isComposing: true });
    expect(isLeftToTheBrowser).toBe(true);
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.keyDown(search, { key: 'Enter' });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('ada'));
  });

  test('keeps a selected value highlighted when the options that hold it arrive', async () => {
    const onChange = mock((_values: string[]) => {});
    const page = (options: typeof people | undefined) => (
      <SearchableSelect
        multiple
        aria-label="Person"
        options={options}
        selectedOptions={people.slice(1, 2)}
        value={['alan']}
        onChange={onChange}
      />
    );
    const { rerender } = render(page(undefined));
    const search = await openPopover();
    const highlighted = () => document.querySelector('[data-active-item]')?.textContent;
    await waitFor(() => expect(highlighted()).toBe('Alan Turing'));

    rerender(page(people));
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3));
    expect(highlighted()).toBe('Alan Turing');
    fireEvent.keyDown(search, { key: 'Enter' });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith([]));
  });

  test('points the search box at the options when there is no selected list', async () => {
    render(<Harness />);
    const search = await openPopover();
    const options = screen.getByRole('listbox', { name: 'Options' });
    expect(search.getAttribute('aria-controls')).toBe(options.id);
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
