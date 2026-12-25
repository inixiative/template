/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { expect, test } from 'bun:test';
import { Modal, type ModalProps } from '@template/ui/components/layout/Modal';
import { ResponsiveDrawer } from '@template/ui/components/layout/ResponsiveDrawer';
import { Toaster } from '@template/ui/components/utility/Toaster';
import { toast } from '@template/ui/lib/toast';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { clickModalBackdrop } from '@template/ui/test/clickModalBackdrop';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { type ComponentType, type ReactElement, useState } from 'react';

const renderPage = async (page: ReactElement, check: () => Promise<void>) =>
  withPage(page, { actor: await buildActorInOrganization(), path: '/', routes: {} }, check);

const pressEscape = () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
const clickClose = () => fireEvent.click(screen.getByRole('button', { name: 'Close' }));

for (const { props, expectedCloses } of [
  { props: {}, expectedCloses: 3 },
  { props: { dismissOnBackdrop: false }, expectedCloses: 2 },
  { props: { isSaving: true }, expectedCloses: 0 },
]) {
  test(`Escape, the backdrop and the button close it ${expectedCloses} times given ${JSON.stringify(props)}`, async () => {
    let closes = 0;
    await renderPage(
      <Modal isOpen title="New token" onClose={() => (closes += 1)} {...props}>
        <p>Fields</p>
      </Modal>,
      async () => {
        await screen.findByRole('dialog', { name: 'New token' });
        pressEscape();
        clickModalBackdrop();
        clickClose();
        expect(closes).toBe(expectedCloses);
      },
    );
  });
}

const DialogOpener = ({ Dialog }: { Dialog: ComponentType<ModalProps> }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Toaster />
      <button type="button" onClick={() => setIsOpen(true)}>
        New token
      </button>
      {isOpen && (
        <Dialog isOpen title="New token" onClose={() => setIsOpen(false)}>
          <textarea aria-label="Token name" autoFocus />
        </Dialog>
      )}
    </>
  );
};

for (const [name, Dialog] of Object.entries({ Modal, ResponsiveDrawer })) {
  test(`${name} opens on its first field and gives focus back when it closes`, async () => {
    await renderPage(<DialogOpener Dialog={Dialog} />, async () => {
      const opener = await screen.findByRole('button', { name: 'New token' });
      opener.focus();
      fireEvent.click(opener);
      await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Token name')));
      expect(opener.closest('[inert]')).toBeTruthy();
      pressEscape();
      await waitFor(() => expect(document.activeElement).toBe(opener));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(opener.closest('[inert]')).toBeNull();
    });
  });
}

test('a dialog with no field to start on takes focus itself, not its close button', async () => {
  await renderPage(
    <Modal isOpen title="New token" onClose={() => {}}>
      <button type="button">Copy</button>
    </Modal>,
    async () => {
      const dialog = await screen.findByRole('dialog', { name: 'New token' });
      await waitFor(() => expect(document.activeElement).toBe(dialog));
    },
  );
});

test('a toast can be read and dismissed while a modal is open', async () => {
  await renderPage(<DialogOpener Dialog={Modal} />, async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'New token' }));
    await screen.findByRole('dialog');
    toast.error('Already taken');
    const message = await screen.findByText('Already taken');
    expect(message.closest('[inert]')).toBeNull();
    fireEvent.mouseDown(message);
    fireEvent.click(message);
    expect(screen.getByRole('dialog')).toBeTruthy();
    toast.dismiss();
  });
});
