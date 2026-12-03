/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@template/ui/components/primitives/Popover';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

afterEach(cleanup);

const Controlled = ({ onOpenChange }: { onOpenChange: (open: boolean) => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        onOpenChange(open);
      }}
    >
      <PopoverTrigger render={<button type="button" />}>Insert field</PopoverTrigger>
      <PopoverContent aria-label="Fields">Pick a field</PopoverContent>
    </Popover>
  );
};

describe('Popover', () => {
  test('opens its content from the trigger and reports the change', async () => {
    const onOpenChange = mock((_open: boolean) => {});
    render(<Controlled onOpenChange={onOpenChange} />);

    expect(screen.queryByText('Pick a field')?.hidden ?? true).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Insert field' }));

    await waitFor(() => expect(screen.getByText('Pick a field').hidden).toBe(false));
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  test('defaultOpen shows the content at once', async () => {
    render(
      <Popover defaultOpen>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent>Already open</PopoverContent>
      </Popover>,
    );
    await waitFor(() => expect(screen.getByText('Already open').hidden).toBe(false));
  });

  test('renders nothing when show is false', () => {
    render(
      <Popover show={false}>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent>Body</PopoverContent>
      </Popover>,
    );
    expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
  });
});
