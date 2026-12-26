/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, expect, mock, test } from 'bun:test';
import { PasswordInput } from '@template/ui/components/primitives/PasswordInput';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

test('the reveal button takes focus and only toggles its own field without submitting', () => {
  const submit = mock();
  render(
    <form onSubmit={submit}>
      <PasswordInput aria-label="Password" />
      <PasswordInput aria-label="Confirm" />
      <PasswordInput aria-label="Locked" disabledText="Locked" />
    </form>,
  );
  const [toggle, , locked] = screen.getAllByRole('button', { name: 'Show password' });
  expect(toggle.tabIndex).toBe(0);
  expect(locked.hasAttribute('disabled')).toBe(true);
  toggle.focus();
  fireEvent.click(toggle);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Hide password' }));
  expect(screen.getByLabelText('Password').getAttribute('type')).toBe('text');
  expect(screen.getByLabelText('Confirm').getAttribute('type')).toBe('password');
  fireEvent.click(toggle);
  expect(screen.getByLabelText('Password').getAttribute('type')).toBe('password');
  expect(submit).not.toHaveBeenCalled();
});
