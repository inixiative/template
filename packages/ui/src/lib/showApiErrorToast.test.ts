/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { expect, spyOn, test } from 'bun:test';
import { TWO_FACTOR_REVERIFY_REQUIRED_CODE } from '@template/shared/auth/twoFactor';
import { showApiErrorToast } from '@template/ui/lib/showApiErrorToast';
import { toast } from '@template/ui/lib/toast';

const toastOf = (error: unknown) => {
  const toasted = spyOn(toast, 'error').mockImplementation(() => 'toast');
  showApiErrorToast(error);
  const [message, options] = toasted.mock.calls[0];
  toasted.mockRestore();
  return [message, (options?.action as { label: string } | undefined)?.label];
};

test('each error says what happened, what to do about it, and offers the way to do it', () => {
  const message = 'Not saved';
  expect(toastOf({ message, guidance: 'fixInput' })).toEqual([
    'Not saved. Please check the details and try again.',
    undefined,
  ]);
  expect(toastOf({ message, guidance: 'tryAgain' })).toEqual([
    'Not saved. Please try again.',
    undefined,
  ]);
  expect(toastOf({ message, guidance: 'requestPermission' })).toEqual([
    'Not saved. Contact an administrator to request access.',
    undefined,
  ]);
  expect(toastOf({ message, guidance: 'refreshAndRetry' })).toEqual(['Not saved', 'Refresh']);
  expect(toastOf({ message, guidance: 'reauthenticate' })).toEqual([
    'Your sign-in has ended. Please log in again.',
    'Login',
  ]);
  expect(toastOf({ message, details: [{ code: TWO_FACTOR_REVERIFY_REQUIRED_CODE }] })).toEqual([
    'Two-factor verification required.',
    'Verify 2FA',
  ]);
  expect(toastOf({ message, guidance: 'contactSupport' })).toEqual([
    'Not saved',
    'Contact Support',
  ]);
});

test('field errors replace the message, and an error without one still says something', () => {
  expect(
    toastOf({ message: 'Invalid', guidance: 'fixInput', fieldErrors: { name: ['Required'] } }),
  ).toEqual(['name: Required. Please check the details and try again.', undefined]);
  expect(toastOf(undefined)).toEqual(['An error occurred', 'Contact Support']);
});
