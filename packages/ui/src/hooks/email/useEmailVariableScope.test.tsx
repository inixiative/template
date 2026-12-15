/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { expect, it } from 'bun:test';
import { lensFor } from '@template/db/lens';
import { defaultEmailLens, emailLens, emailSurface } from '@template/email/rules/emailLens';
import { useEmailVariableScope } from '@template/ui/hooks/email/useEmailVariableScope';
import { fieldChipLabel } from '@template/ui/lib/email/fieldChipLabel';
import { act, renderHook } from '@testing-library/react';

it('restricts field search and insertion to the selected send and loop', () => {
  const source = emailSurface(defaultEmailLens);
  const decoration = {
    facets: [],
    labels: {
      paths: { 'recipient.organizationUsers.organization.name': { label: 'Team title' } },
      models: { 'OrganizationUser.role': { label: 'Membership role' } },
    },
  };
  let bindings: string[] = [];
  const { result, rerender, unmount } = renderHook(
    (current: typeof source | undefined) => useEmailVariableScope(current, bindings, decoration),
    { initialProps: source },
  );
  const loop = result.current.rows.find(
    (row) => row.type === 'loop' && row.path === 'recipient.organizationUsers',
  );
  if (loop?.type !== 'loop') throw new Error('missing loop');
  expect(result.current.search('team title')).toHaveLength(0);
  expect(result.current.search('recipient name').map((row) => row.path)).toContain(
    'recipient.name',
  );
  act(() => result.current.enter(loop.loop));
  const [row] = result.current.search('TEAM title');
  if (row?.type !== 'value') throw new Error('missing value');
  expect(fieldChipLabel(row.path, null, result.current.labels)).toBe('Team title');
  const [roleRow] = result.current.search('membership role');
  if (roleRow?.type !== 'value') throw new Error('missing model-labeled value');
  expect(fieldChipLabel(roleRow.path, null, result.current.labels)).toBe('Membership role');
  expect(result.current.labels.get('organization-user.organization.id')).toBe('Id');
  const changes: unknown[] = [];
  const editor = {
    currentSelection: () => ({ doc: 'Hello', from: 5, to: 5, insertAt: 5 }),
    replaceRange: (...args: unknown[]) => {
      changes.push(args);
    },
  };
  expect(result.current.insert(editor, row)).toBe(true);
  expect(changes).toEqual([[5, 5, row.snippet]]);
  expect(row.snippet).toContain('{{#each recipient.organizationUsers');
  expect(row.snippet).toContain(`{{${row.path}}}`);
  bindings = result.current.frames.map((frame) => frame.binding);
  rerender(source);
  expect(result.current.insert(editor, row)).toBe(false);
  expect(result.current.frames).toHaveLength(0);
  rerender(undefined);
  expect(result.current.rows).toHaveLength(0);
  expect(result.current.insert(editor, row)).toBe(false);
  expect(changes).toHaveLength(1);
  unmount();
});

it('qualifies flat chip labels with their slot group when multiple slots share a field label', () => {
  const source = emailSurface(emailLens({ sender: lensFor('Organization') }));
  const { result, unmount } = renderHook(() => useEmailVariableScope(source));
  expect(result.current.labels.get('recipient.name')).toBe('Recipient name');
  expect(result.current.labels.get('sender.name')).toBe('Sender name');
  expect(result.current.fieldLabels.get('recipient.name')).toEqual({
    label: 'Name',
    ownLabel: 'Name',
    group: 'Recipient',
  });
  expect(result.current.search('sender name').map((row) => row.path)).toContain('sender.name');
  unmount();
});
