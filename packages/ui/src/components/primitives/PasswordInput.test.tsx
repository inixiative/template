/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, expect, mock, test } from 'bun:test';
import { PasswordInput } from '@template/ui/components/primitives/PasswordInput';
import { EDITOR_FIELD } from '@template/ui/store';
import { brandEditorHandler } from '@template/ui/store/editors/editorField';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement, createRef } from 'react';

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

test('refuses Zustand editor field bindings at compile time and runtime, including with ref, key, and createElement', () => {
  const editorBoundProps = {
    [EDITOR_FIELD]: true as const,
    value: 'secret',
    onChange: brandEditorHandler(() => {}),
  };
  expect(() =>
    render(
      // @ts-expect-error PasswordInput forbids Zustand editor bindings
      <PasswordInput aria-label="Secret" {...editorBoundProps} />,
    ),
  ).toThrow(/PasswordInput cannot bind to Zustand editor state/);

  // React 19 forwardRef/key/createElement copy string keys with for..in; branded onChange still throws
  const ref = createRef<HTMLInputElement>();
  expect(() =>
    render(
      // @ts-expect-error PasswordInput forbids Zustand editor bindings
      <PasswordInput ref={ref} aria-label="SecretWithRef" {...editorBoundProps} />,
    ),
  ).toThrow(/PasswordInput cannot bind to Zustand editor state/);

  expect(() =>
    render(
      // @ts-expect-error PasswordInput forbids Zustand editor bindings
      <PasswordInput {...editorBoundProps} key="pw" aria-label="SecretWithKey" />,
    ),
  ).toThrow(/PasswordInput cannot bind to Zustand editor state/);

  expect(() =>
    render(
      createElement(PasswordInput, {
        'aria-label': 'SecretCreateEl',
        value: editorBoundProps.value,
        onChange: editorBoundProps.onChange,
      }),
    ),
  ).toThrow(/PasswordInput cannot bind to Zustand editor state/);
});
