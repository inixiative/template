/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfirmationDialog } from '@template/ui/components/primitives/ConfirmationDialog';
import { ConfirmationDialogProvider } from '@template/ui/components/primitives/ConfirmationDialogProvider';
import { useConfirmation } from '@template/ui/hooks/useConfirmation';
import { act, cleanup, fireEvent, render as renderUnwrapped, screen } from '@testing-library/react';
import { type ReactNode, useState } from 'react';

const render = (ui: ReactNode) =>
  renderUnwrapped(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

afterEach(cleanup);

const DeleteButton = ({ onAnswer }: { onAnswer: (isConfirmed: boolean) => void }) => {
  const { confirm } = useConfirmation();
  return (
    <button
      type="button"
      onClick={async () =>
        onAnswer(
          await confirm({
            title: 'Delete template?',
            description: 'It will no longer be sendable.',
            confirmText: 'Delete',
            variant: 'destructive',
          }),
        )
      }
    >
      Delete
    </button>
  );
};

describe('ConfirmationDialog', () => {
  test('shows its title and description and confirms or cancels', () => {
    const onConfirm = mock(() => {});
    const onClose = mock(() => {});
    render(
      <ConfirmationDialog
        open
        title="Discard changes?"
        description="Your edits are not saved."
        confirmText="Discard"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('dialog').textContent).toContain('Your edits are not saved.');
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('while loading it shows the busy text and cannot be dismissed', () => {
    const onClose = mock(() => {});
    render(
      <ConfirmationDialog
        open
        title="Revert?"
        description="Back to the default."
        isLoading="Reverting…"
        onConfirm={() => {}}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('status', { name: 'Reverting…' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  test('renders nothing when closed', () => {
    const Closed = () => {
      const [isOpen] = useState(false);
      return (
        <ConfirmationDialog
          open={isOpen}
          title="t"
          description="d"
          onConfirm={() => {}}
          onClose={() => {}}
        />
      );
    };
    render(<Closed />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('useConfirmation', () => {
  test('resolves true when confirmed and closes the dialog', async () => {
    const onAnswer = mock((_isConfirmed: boolean) => {});
    render(
      <ConfirmationDialogProvider>
        <DeleteButton onAnswer={onAnswer} />
      </ConfirmationDialogProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('dialog').textContent).toContain('Delete template?');

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1) as HTMLElement);
    });

    expect(onAnswer).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('resolves false when cancelled', async () => {
    const onAnswer = mock((_isConfirmed: boolean) => {});
    render(
      <ConfirmationDialogProvider>
        <DeleteButton onAnswer={onAnswer} />
      </ConfirmationDialogProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    });

    expect(onAnswer).toHaveBeenCalledWith(false);
  });

  test('throws outside a provider', () => {
    const Orphan = () => {
      useConfirmation();
      return null;
    };
    const consoleError = console.error;
    console.error = () => {};
    expect(() => renderUnwrapped(<Orphan />)).toThrow('ConfirmationDialogProvider');
    console.error = consoleError;
  });
});
