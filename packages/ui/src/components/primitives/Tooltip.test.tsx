/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { Button } from '@template/ui/components/primitives/Button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@template/ui/components/primitives/Tooltip';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

afterEach(cleanup);

describe('Tooltip', () => {
  test('shows its content when the trigger takes keyboard focus', async () => {
    render(
      <Tooltip showTimeout={0}>
        <TooltipTrigger render={<button type="button" />}>Save</TooltipTrigger>
        <TooltipContent>Saves the draft</TooltipContent>
      </Tooltip>,
    );
    fireEvent.keyDown(document.body, { key: 'Tab' });
    act(() => screen.getByRole('button', { name: 'Save' }).focus());
    await waitFor(() =>
      expect(screen.getByRole('tooltip').textContent).toContain('Saves the draft'),
    );
  });
});

describe('Button tooltip', () => {
  test('renders a plain button when no tooltip is given', () => {
    render(<Button>Plain</Button>);
    const button = screen.getByRole('button', { name: 'Plain' });
    expect(button.getAttribute('data-slot')).toBeNull();
  });

  test('wraps the button in a tooltip trigger and still clicks', () => {
    const onClick = mock(() => {});
    render(
      <Button tooltip="Adds a row" onClick={onClick}>
        Add
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Add' });
    expect(button.getAttribute('data-slot')).toBe('tooltip-trigger');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test('a disabled button keeps its tooltip reachable and ignores clicks', () => {
    const onClick = mock(() => {});
    render(
      <Button tooltip="Nothing to save yet" disabled onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
