/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { expect, test } from 'bun:test';
import { Modal } from '@template/ui/components/layout/Modal';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen } from '@testing-library/react';

for (const { isSaving, expectedCloses } of [
  { isSaving: false, expectedCloses: 3 },
  { isSaving: true, expectedCloses: 0 },
]) {
  test(`${isSaving ? 'cannot' : 'can'} be dismissed while isSaving is ${isSaving}`, async () => {
    const actor = await buildActorInOrganization();
    let closes = 0;
    await withPage(
      <Modal isOpen isSaving={isSaving} title="New token" onClose={() => (closes += 1)}>
        <p>Fields</p>
      </Modal>,
      { actor, path: '/', routes: {} },
      async () => {
        fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
        for (const button of screen.getAllByRole('button', { name: 'Close modal' }))
          fireEvent.click(button);
        expect(closes).toBe(expectedCloses);
      },
    );
  });
}
