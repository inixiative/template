/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import type { Categorization } from '@inixiative/json-rules';
import type { RuleBuilderSource } from '@inixiative/rules-builder';
import { CategorizationBuilder } from '@template/ui/components/rules/categorization/CategorizationBuilder';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

const map: RuleBuilderSource['maps'][string] = {
  models: {
    Account: {
      fields: {
        tier: { kind: 'scalar', type: 'String' },
        seats: { kind: 'scalar', type: 'Int' },
        active: { kind: 'scalar', type: 'Boolean' },
      },
    },
  },
};

const source: RuleBuilderSource = {
  mapName: 'app',
  model: 'Account',
  maps: { app: map },
  narrowing: {
    root: {
      picks: ['tier', 'seats', 'active'],
    },
  },
};

const lastCategorization = (onChange: ReturnType<typeof mock>) =>
  onChange.mock.calls.at(-1)?.[0] as Categorization | undefined;

describe('CategorizationBuilder', () => {
  test('renders cases, match mode, otherwise fallback, and inferred type', () => {
    render(
      <CategorizationBuilder
        source={source}
        defaultValue={{
          cases: [
            {
              if: { all: [{ field: 'seats', operator: 'greaterThan', value: 100 }] },
              then: 'enterprise',
            },
            {
              if: { all: [{ field: 'seats', operator: 'lessThan', value: 10 }] },
              then: { path: 'tier' },
            },
          ],
          default: 'standard',
        }}
      />,
    );

    expect(screen.getByText('Case 1')).toBeTruthy();
    expect(screen.getByText('Case 2')).toBeTruthy();
    expect(screen.getByText('otherwise')).toBeTruthy();
    expect(screen.getByLabelText('Match mode')).toHaveProperty('value', 'first');
    expect(screen.getByLabelText('Inferred type: String?')).toBeTruthy();
  });

  test('adds, reorders, edits, and removes cases', () => {
    const onChange = mock((_categorization: Categorization) => {});
    render(
      <CategorizationBuilder
        source={source}
        onChange={onChange}
        defaultValue={{
          cases: [
            { if: { all: [] }, then: 'first' },
            { if: { all: [] }, then: 'second' },
          ],
        }}
      />,
    );

    const moveUpButtons = screen.getAllByRole('button', { name: 'Move case up' });
    const moveDownButtons = screen.getAllByRole('button', { name: 'Move case down' });
    expect((moveUpButtons[0] as HTMLButtonElement).disabled).toBe(true);
    expect((moveDownButtons[1] as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(moveUpButtons[1] as HTMLElement);
    expect(lastCategorization(onChange)?.cases.map((entry) => entry.then)).toEqual([
      'second',
      'first',
    ]);

    fireEvent.click(screen.getByRole('button', { name: '+ Case' }));
    expect(lastCategorization(onChange)?.cases).toHaveLength(3);

    fireEvent.click(screen.getAllByRole('button', { name: 'Remove case' })[0] as HTMLElement);
    expect(lastCategorization(onChange)?.cases).toHaveLength(2);
  });

  test('switches match mode and adds or removes otherwise fallback', () => {
    const onChange = mock((_categorization: Categorization) => {});
    render(
      <CategorizationBuilder
        source={source}
        onChange={onChange}
        defaultValue={{ cases: [{ if: { all: [] }, then: 'vip' }] }}
      />,
    );

    fireEvent.change(screen.getByLabelText('Match mode'), { target: { value: 'all' } });
    expect(lastCategorization(onChange)?.match).toBe('all');

    fireEvent.click(screen.getByRole('button', { name: '+ Otherwise' }));
    expect(lastCategorization(onChange)).toMatchObject({ match: 'all', default: '' });

    fireEvent.click(screen.getByRole('button', { name: 'Remove otherwise' }));
    expect(lastCategorization(onChange)).not.toHaveProperty('default');
  });

  test('surfaces case type mismatch issues and acceptsType rejection', () => {
    render(
      <CategorizationBuilder
        source={source}
        defaultValue={{
          cases: [
            { if: { all: [] }, then: 'enterprise' },
            { if: { all: [] }, then: { path: 'seats' } },
          ],
        }}
      />,
    );

    const caseCards = document.querySelectorAll('[data-slot="categorization-case"]');
    expect(caseCards[0]?.getAttribute('aria-invalid')).toBe('false');
    expect(caseCards[1]?.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert')).toBeTruthy();

    cleanup();
    render(
      <CategorizationBuilder
        source={source}
        defaultValue={{ cases: [{ if: { all: [] }, then: 5 }], default: 1 }}
        acceptsType={(type) => type.kind === 'String'}
      />,
    );

    expect(screen.getByLabelText('Incompatible type: Int')).toBeTruthy();
  });

  test('marks container inert when disabled', () => {
    const { container } = render(<CategorizationBuilder source={source} disabled />);
    const root = container.querySelector('[data-slot="categorization-builder"]');
    expect(root?.getAttribute('aria-disabled')).toBe('true');
    expect(root?.hasAttribute('inert')).toBe(true);
  });
});
