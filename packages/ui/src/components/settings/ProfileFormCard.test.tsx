/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, expect, test } from 'bun:test';
import { ProfileFormCard } from '@template/ui/components/settings/ProfileFormCard';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

const profile = { name: 'Acme', slug: 'acme' };
const nameInput = () => screen.getByLabelText<HTMLInputElement>('Name');
const typeName = (value: string) => fireEvent.change(nameInput(), { target: { value } });

const setup = () => {
  let finishSave = () => {};
  render(
    <ProfileFormCard
      profile={profile}
      onSave={(_, { onSuccess }) => {
        finishSave = onSuccess;
      }}
    />,
  );
  typeName('First');
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
  return { finishSave: () => act(() => finishSave()) };
};

test('a finished save shows the profile again', () => {
  const { finishSave } = setup();
  finishSave();
  expect(nameInput().value).toBe('Acme');
});

test('text typed while a save runs survives it', () => {
  const { finishSave } = setup();
  typeName('First and more');
  finishSave();
  expect(nameInput().value).toBe('First and more');
});
