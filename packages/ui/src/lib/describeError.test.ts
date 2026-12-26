import { describe, expect, it } from 'bun:test';
import { describeError } from '@template/ui/lib/describeError';

describe('describeError', () => {
  it('pairs a friendly message with the raw error as detail', () => {
    expect(describeError(new Error('Invalid email or password'), 'Log in failed.')).toEqual({
      message: 'Log in failed.',
      detail: 'Invalid email or password',
    });
  });

  it('keeps bare OAuth codes as detail', () => {
    expect(describeError('state_mismatch', 'Log in failed.')).toEqual({
      message: 'Log in failed.',
      detail: 'state_mismatch',
    });
  });

  it('reads better-auth client error objects', () => {
    expect(
      describeError({ status: 401, statusText: 'Unauthorized', code: 'INVALID_TOKEN' }, 'x').detail,
    ).toBe('INVALID_TOKEN');
  });

  it('omits detail when there is no raw message or it repeats the friendly one', () => {
    expect(describeError(undefined, 'Log in failed.')).toEqual({
      message: 'Log in failed.',
      detail: undefined,
    });
    expect(describeError('Log in failed.', 'Log in failed.')).toEqual({
      message: 'Log in failed.',
      detail: undefined,
    });
  });

  it('without a friendly message, shows a crash with its stack and an API error by its message only', () => {
    const error = new Error('boom');
    expect(describeError(error)).toEqual({ message: 'boom', detail: error.stack });
    expect(describeError({ error: 'INTERNAL', message: 'The database is away' })).toEqual({
      message: 'The database is away',
    });
    expect(describeError({ status: 500 })).toEqual({ message: 'Request failed' });
    expect(describeError(undefined)).toEqual({ message: 'Request failed' });
  });

  it('never shows the page a proxy answers with when the API is down', () => {
    expect(describeError('<html><h1>502 Bad Gateway</h1></html>')).toEqual({
      message: 'Request failed',
    });
  });

  it('says which fields were refused instead of the general message', () => {
    const error = {
      message: 'Validation failed',
      fieldErrors: { name: ['Too short'], '': ['Pick one owner'] },
    };
    expect(describeError(error).message).toBe('name: Too short; Pick one owner');
    expect(describeError(error, 'Sign up failed.')).toEqual({
      message: 'Sign up failed.',
      detail: 'name: Too short; Pick one owner',
    });
    expect(describeError({ message: 'Validation failed', fieldErrors: {} }).message).toBe(
      'Validation failed',
    );
  });
});
