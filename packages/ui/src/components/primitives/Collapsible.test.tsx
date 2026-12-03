/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@template/ui/components/primitives/Collapsible';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

afterEach(cleanup);

describe('Collapsible', () => {
  test('starts closed and opens its content from the trigger', async () => {
    const onOpenChange = mock((_open: boolean) => {});
    render(
      <Collapsible onOpenChange={onOpenChange}>
        <CollapsibleTrigger>Details</CollapsibleTrigger>
        <CollapsibleContent>Hidden details</CollapsibleContent>
      </Collapsible>,
    );

    const trigger = screen.getByRole('button', { name: 'Details' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Hidden details')?.hidden ?? true).toBe(true);

    fireEvent.click(trigger);

    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.getByText('Hidden details').hidden).toBe(false);
  });

  test('defaultOpen shows the content at once', () => {
    render(
      <Collapsible defaultOpen>
        <CollapsibleTrigger>Details</CollapsibleTrigger>
        <CollapsibleContent>Visible details</CollapsibleContent>
      </Collapsible>,
    );
    expect(screen.getByRole('button', { name: 'Details' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(screen.getByText('Visible details').hidden).toBe(false);
  });

  test('renders nothing when show is false', () => {
    render(
      <Collapsible show={false}>
        <CollapsibleTrigger>Details</CollapsibleTrigger>
        <CollapsibleContent>Body</CollapsibleContent>
      </Collapsible>,
    );
    expect(screen.queryByRole('button', { name: 'Details' })).toBeNull();
  });
});
