/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, expect, mock, test } from 'bun:test';
import { Confirmation } from '@template/ui/components/confirmation/Confirmation';
import { ConfirmationModal } from '@template/ui/components/confirmation/ConfirmationModal';
import { Button } from '@template/ui/components/primitives/Button';
import { useConfirmation } from '@template/ui/hooks/useConfirmation';
import { answerConfirmation } from '@template/ui/test/answerConfirmation';
import { clickModalBackdrop } from '@template/ui/test/clickModalBackdrop';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type FormEvent, type ReactNode, useState } from 'react';

afterEach(cleanup);

const confirmation = (
  <Confirmation
    title="Delete Old token?"
    description="Anything using it stops working."
    confirmLabel="Delete token"
    variant="destructive"
  />
);

const clickDelete = () => fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
const pressEscape = async () =>
  fireEvent.keyDown(await screen.findByRole('alertdialog'), { key: 'Escape' });
const waitForNoConfirmation = () =>
  waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());

test('a button with a confirmation acts once, and only after a yes', async () => {
  const onDelete = mock(() => {});
  render(
    <>
      <ConfirmationModal />
      <Button onClick={onDelete} confirmation={confirmation}>
        Delete
      </Button>
    </>,
  );

  clickDelete();
  const dialog = await screen.findByRole('alertdialog', { name: 'Delete Old token?' });
  expect(dialog.textContent).toContain('Anything using it stops working.');
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' })),
  );
  expect(onDelete).not.toHaveBeenCalled();

  await answerConfirmation('Delete token');
  await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  await waitForNoConfirmation();
});

for (const [name, sayNo] of Object.entries({
  Cancel: () => answerConfirmation('Cancel'),
  'the close button': () => answerConfirmation('Close'),
  Escape: pressEscape,
})) {
  test(`${name} means no, and the button can be asked again`, async () => {
    const onDelete = mock(() => {});
    render(
      <>
        <ConfirmationModal />
        <Button onClick={onDelete} confirmation={confirmation}>
          Delete
        </Button>
      </>,
    );

    clickDelete();
    await sayNo();
    await waitForNoConfirmation();
    expect(onDelete).not.toHaveBeenCalled();

    clickDelete();
    await answerConfirmation('Delete token');
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  });
}

test('a stray click outside does not answer', async () => {
  render(
    <>
      <ConfirmationModal />
      <Button confirmation={confirmation}>Delete</Button>
    </>,
  );
  clickDelete();
  await screen.findByRole('alertdialog');
  clickModalBackdrop();
  expect(screen.getByRole('alertdialog')).toBeTruthy();
});

test('neither the click nor the answer reaches the row the button sits in', async () => {
  const onOpenRow = mock(() => {});
  const onDelete = mock(() => {});
  render(
    <>
      <ConfirmationModal />
      {/* biome-ignore lint/a11y: stands in for a clickable table row */}
      <div onClick={onOpenRow}>
        <Button onClick={onDelete} confirmation={confirmation}>
          Delete
        </Button>
      </div>
    </>,
  );
  clickDelete();
  await answerConfirmation('Delete token');
  await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  expect(onOpenRow).not.toHaveBeenCalled();
});

test('a form asks once its fields are valid, and is sent once after a yes', async () => {
  const onSubmit = mock((event: FormEvent) => event.preventDefault());
  render(
    <>
      <ConfirmationModal />
      <form onSubmit={onSubmit}>
        <input aria-label="Name" required />
        <Button type="submit" confirmation={confirmation}>
          Send
        </Button>
      </form>
    </>,
  );
  const clickSend = () => fireEvent.click(screen.getByRole('button', { name: 'Send' }));

  clickSend();
  await Promise.resolve();
  expect(screen.queryByRole('alertdialog')).toBeNull();

  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Field team' } });
  clickSend();
  await answerConfirmation('Cancel');
  await waitForNoConfirmation();
  expect(onSubmit).not.toHaveBeenCalled();

  clickSend();
  await answerConfirmation('Delete token');
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
});

test('a phrase has to be typed before the answer can be yes', async () => {
  const onDelete = mock(() => {});
  render(
    <>
      <ConfirmationModal />
      <Button
        onClick={onDelete}
        confirmation={
          <Confirmation
            title="Delete Acme?"
            description="Everyone in it loses access."
            confirmLabel="Delete organization"
            phrase="Acme"
          />
        }
      >
        Delete
      </Button>
    </>,
  );

  clickDelete();
  const phrase = await screen.findByLabelText<HTMLInputElement>('Type Acme to confirm');
  await waitFor(() => expect(document.activeElement).toBe(phrase));
  const yes = screen.getByRole<HTMLButtonElement>('button', { name: 'Delete organization' });
  expect(yes.disabled).toBe(true);
  fireEvent.change(phrase, { target: { value: 'acme' } });
  expect(yes.disabled).toBe(true);

  fireEvent.change(phrase, { target: { value: 'Acme ' } });
  fireEvent.click(yes);
  await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  await waitForNoConfirmation();
});

test('a confirmation that replaces another starts with nothing typed', async () => {
  const AsksAgain = () => {
    const { confirm } = useConfirmation();
    const [count, setCount] = useState(1);
    const ask = () => {
      setCount(count + 1);
      void confirm(
        <Confirmation title={`Ask ${count}`} description="" confirmLabel="Yes" phrase="Acme" />,
      );
    };
    return (
      <button type="button" onClick={ask}>
        Delete
      </button>
    );
  };
  render(
    <>
      <ConfirmationModal />
      <AsksAgain />
    </>,
  );
  const deleteButton = screen.getByRole('button', { name: 'Delete' });
  const phraseField = () => screen.getByLabelText<HTMLInputElement>('Type Acme to confirm');

  fireEvent.click(deleteButton);
  await screen.findByRole('alertdialog', { name: 'Ask 1' });
  fireEvent.change(phraseField(), { target: { value: 'Acme' } });
  fireEvent.click(deleteButton);
  await screen.findByRole('alertdialog', { name: 'Ask 2' });
  expect(phraseField().value).toBe('');
});

const Asker = ({ onAnswer }: { onAnswer: (isConfirmed: boolean) => void }) => {
  const { confirm } = useConfirmation();
  return (
    <button type="button" onClick={async () => onAnswer(await confirm(confirmation))}>
      Delete
    </button>
  );
};

const LeavablePage = ({
  onAnswer,
  children,
}: {
  onAnswer: (isConfirmed: boolean) => void;
  children?: ReactNode;
}) => {
  const [hasLeft, setHasLeft] = useState(false);
  return (
    <>
      <ConfirmationModal />
      {!hasLeft && <Asker onAnswer={onAnswer} />}
      {children}
      <button type="button" onClick={() => setHasLeft(true)}>
        Leave
      </button>
    </>
  );
};

test('a confirmation goes away with what asked it, and counts as no', async () => {
  const onAnswer = mock((_isConfirmed: boolean) => {});
  render(<LeavablePage onAnswer={onAnswer} />);
  clickDelete();
  await screen.findByRole('alertdialog');
  fireEvent.click(screen.getByText('Leave'));
  await waitForNoConfirmation();
  await waitFor(() => expect(onAnswer.mock.calls).toEqual([[false]]));
});

test('a confirmation stays when something that asked before it leaves', async () => {
  const onAnswer = mock((_isConfirmed: boolean) => {});
  const onArchive = mock(() => {});
  render(
    <LeavablePage onAnswer={onAnswer}>
      <Button
        onClick={onArchive}
        confirmation={<Confirmation title="Archive?" description="" confirmLabel="Yes" />}
      >
        Archive
      </Button>
    </LeavablePage>,
  );
  clickDelete();
  await screen.findByRole('alertdialog', { name: 'Delete Old token?' });
  fireEvent.click(screen.getByText('Archive'));
  await screen.findByRole('alertdialog', { name: 'Archive?' });
  expect(onAnswer.mock.calls).toEqual([[false]]);

  fireEvent.click(screen.getByText('Leave'));
  await answerConfirmation('Yes');
  await waitFor(() => expect(onArchive).toHaveBeenCalledTimes(1));
});
