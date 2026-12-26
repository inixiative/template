/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { EmailVariablePicker } from '@template/ui/components/email/EmailVariablePicker';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const source = (full: boolean): RuleBuilderSource => ({
  mapName: 'email',
  model: 'Email',
  maps: {
    email: {
      models: {
        Email: {
          fields: {
            recipient: { kind: 'object', type: 'User' },
            data: { kind: 'object', type: 'Data' },
          },
        },
        User: {
          fields: {
            name: { kind: 'scalar', type: 'String' },
            email: { kind: 'scalar', type: 'String' },
            organizationUsers: { kind: 'object', type: 'OrganizationUser', isList: true },
          },
        },
        OrganizationUser: { fields: { role: { kind: 'scalar', type: 'String' } } },
        Data: { fields: { name: { kind: 'scalar', type: 'String' } } },
      },
    },
  },
  narrowing: {
    root: {
      relations: {
        recipient: full
          ? { picks: ['name', 'email'], relations: { organizationUsers: { picks: ['role'] } } }
          : { picks: ['email'] },
        data: { picks: ['name'] },
      },
    },
  },
});

const decoration: Decoration = {
  facets: [],
  labels: {
    paths: {
      recipient: { label: 'Recipient' },
      data: { label: 'Data' },
      'recipient.organizationUsers': { label: 'Memberships' },
    },
  },
};

const openPicker = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('combobox', { name: 'Insert field' }));
  });
  return screen.findByPlaceholderText('Search…');
};

const setup = () => {
  const onInsert = mock((_snippet: string) => {});
  const picker = (full: boolean) => (
    <EmailVariablePicker source={source(full)} decoration={decoration} onInsert={onInsert} />
  );
  const { rerender } = render(picker(true));
  return { onInsert, narrow: () => act(async () => rerender(picker(false))) };
};

afterEach(cleanup);

describe('EmailVariablePicker', () => {
  test('an opaque data bag has no insertable value at its root', async () => {
    const opaque: RuleBuilderSource = {
      mapName: 'email',
      model: 'Email',
      maps: {
        email: { models: { Email: { fields: { data: { kind: 'scalar', type: 'Json' } } } } },
      },
    };
    const onInsert = mock((_snippet: string) => {});
    render(<EmailVariablePicker source={opaque} decoration={decoration} onInsert={onInsert} />);
    await openPicker();
    expect(screen.queryByRole('option')).toBeNull();
    expect(onInsert).not.toHaveBeenCalled();
  });

  test('search distinguishes identical leaf names and only selection emits a snippet', async () => {
    const { onInsert } = setup();
    fireEvent.change(await openPicker(), { target: { value: 'name' } });
    await waitFor(() => expect(screen.queryByText('Recipient → email')).toBeNull());
    expect(screen.getByText('Data → name')).toBeTruthy();
    expect(onInsert).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Recipient → name'));
    expect(onInsert.mock.calls).toEqual([['{{recipient.name}}']]);
  });

  test('a reduced lens removes old options while open', async () => {
    const { onInsert, narrow } = setup();
    await openPicker();
    const old = screen.getByText('Recipient → name');
    await narrow();
    expect(screen.queryByText('Recipient → name')).toBeNull();
    fireEvent.click(old);
    expect(onInsert).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Recipient → email'));
    expect(onInsert.mock.calls).toEqual([['{{recipient.email}}']]);
  });

  test('entering a collection browses its fields and wraps a chosen value once', async () => {
    const { onInsert } = setup();
    await openPicker();
    fireEvent.click(screen.getByText('Memberships ›'));
    await openPicker();
    expect(onInsert).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Memberships → role'));
    expect(onInsert.mock.calls).toEqual([
      [
        '{{#each recipient.organizationUsers as=organization-users}}{{organization-users.role}}{{/each}}',
      ],
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await openPicker();
    expect(screen.getByText('Recipient → email')).toBeTruthy();
    expect(onInsert).toHaveBeenCalledTimes(1);
  });

  test('a revoked collection cannot strand the picker on its old scope', async () => {
    const { onInsert, narrow } = setup();
    await openPicker();
    fireEvent.click(screen.getByText('Memberships ›'));
    await openPicker();
    await narrow();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.queryByText(/Memberships/)).toBeNull();
    expect(screen.getByText('Recipient → email')).toBeTruthy();
    expect(onInsert).not.toHaveBeenCalled();
  });
});
