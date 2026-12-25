/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, expect, test } from 'bun:test';
import { QueryClientProvider, queryOptions } from '@tanstack/react-query';
import { ProfileFormCard } from '@template/ui/components/settings/ProfileFormCard';
import { createAppQueryClient } from '@template/ui/lib/createAppQueryClient';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

const profileQuery = queryOptions({
  queryKey: ['profile'],
  queryFn: () => ({ data: { name: 'Acme', slug: 'acme' } }),
});
const nameInput = () => screen.getByLabelText<HTMLInputElement>('Name');
const typeName = (value: string) => fireEvent.change(nameInput(), { target: { value } });

const setup = async () => {
  let finishSave = () => {};
  render(
    <QueryClientProvider client={createAppQueryClient()}>
      <ProfileFormCard
        query={profileQuery}
        onSave={(_, { onSuccess }) => {
          finishSave = onSuccess;
        }}
      />
    </QueryClientProvider>,
  );
  await screen.findByDisplayValue('Acme');
  typeName('First');
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
  return { finishSave: () => act(() => finishSave()) };
};

test('a finished save shows the profile again', async () => {
  const { finishSave } = await setup();
  finishSave();
  expect(nameInput().value).toBe('Acme');
});

test('text typed while a save runs survives it', async () => {
  const { finishSave } = await setup();
  typeName('First and more');
  finishSave();
  expect(nameInput().value).toBe('First and more');
});
