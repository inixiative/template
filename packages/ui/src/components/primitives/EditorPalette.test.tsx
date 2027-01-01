/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, it, mock } from 'bun:test';
import {
  EditorPalette,
  type EditorPaletteGroup,
} from '@template/ui/components/primitives/EditorPalette';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';

afterEach(cleanup);

describe('EditorPalette', () => {
  it('renders nothing when all groups are empty and no contextLabel is provided', () => {
    const { container } = render(<EditorPalette groups={[{ id: 'empty', items: [] }]} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders grouped actions, skips empty groups, shows contextLabel, and invokes onSelect', () => {
    const onVariable = mock(() => {});
    const onSlot = mock(() => {});
    const groups: EditorPaletteGroup[] = [
      {
        id: 'data',
        label: 'Data',
        items: [{ id: 'variable', label: 'Variable', glyph: '{{}}', onSelect: onVariable }],
      },
      { id: 'empty', items: [] },
      {
        id: 'compose',
        label: 'Compose',
        items: [
          {
            id: 'slot',
            label: 'Slot override',
            glyph: '#slot',
            contextual: true,
            onSelect: onSlot,
          },
        ],
      },
    ];

    render(<EditorPalette groups={groups} contextLabel="component:brand-card" />);

    expect(screen.getByText('component:brand-card')).toBeTruthy();
    expect(screen.getAllByRole('group')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Variable' }));
    fireEvent.click(screen.getByRole('button', { name: 'Slot override' }));

    expect(onVariable).toHaveBeenCalledTimes(1);
    expect(onSlot).toHaveBeenCalledTimes(1);
  });

  it('collapses and expands palette items via the toggle button', () => {
    const groups: EditorPaletteGroup[] = [
      {
        id: 'fields',
        items: [{ id: 'text', label: 'Text field', onSelect: () => {} }],
      },
    ];

    render(<EditorPalette groups={groups} />);
    expect(screen.getByRole('button', { name: 'Text field' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Hide palette' }));
    expect(screen.queryByRole('button', { name: 'Text field' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show palette' }));
    expect(screen.getByRole('button', { name: 'Text field' })).toBeTruthy();
  });

  it('disables all palette items when disabled is true and respects per-item active/disabled flags', () => {
    const onClick = mock(() => {});
    const groups: EditorPaletteGroup[] = [
      {
        id: 'actions',
        items: [
          { id: 'a', label: 'Alpha', active: true, onSelect: onClick },
          { id: 'b', label: 'Beta', disabled: true, onSelect: onClick },
        ],
      },
    ];

    const { rerender } = render(<EditorPalette groups={groups} />);
    expect(screen.getByRole('button', { name: 'Alpha' }).getAttribute('aria-pressed')).toBe('true');
    expect((screen.getByRole('button', { name: 'Beta' }) as HTMLButtonElement).disabled).toBe(true);

    rerender(<EditorPalette groups={groups} disabled />);
    expect((screen.getByRole('button', { name: 'Alpha' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('supports target-agnostic structured draft mutations without text or caret coupling', () => {
    const StructuredDraftHarness = () => {
      const [fields, setFields] = useState<string[]>(['email']);
      return (
        <div>
          <output data-testid="fields">{fields.join(',')}</output>
          <EditorPalette
            contextLabel="Form: Signup"
            groups={[
              {
                id: 'form-fields',
                items: [
                  {
                    id: 'add-phone',
                    label: 'Add phone',
                    onSelect: () => setFields((prev) => [...prev, 'phone']),
                  },
                ],
              },
            ]}
          />
        </div>
      );
    };

    render(<StructuredDraftHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Add phone' }));
    expect(screen.getByTestId('fields').textContent).toBe('email,phone');
  });
});
