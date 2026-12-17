import { describe, expect, it } from 'bun:test';
import { throwIfFailures } from '@template/shared/utils';

const thrownBy = (run: () => void): unknown => {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
};

describe('throwIfFailures', () => {
  it('returns when nothing failed', () => {
    expect(thrownBy(() => throwIfFailures('work failed', []))).toBeUndefined();
  });

  it('throws the one error itself when a single task failed', () => {
    const error = new Error('boom');

    expect(thrownBy(() => throwIfFailures('work failed', [error]))).toBe(error);
  });

  it('wraps a single thrown non-error with the context', () => {
    expect(() => throwIfFailures('work failed', ['boom'])).toThrow('work failed: boom');
  });

  it('throws several failures as one AggregateError that keeps each of them', () => {
    const errors = [new Error('first'), new Error('second')];

    const failure = thrownBy(() => throwIfFailures('work failed', errors));

    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).errors).toEqual(errors);
    expect((failure as AggregateError).message).toBe('work failed: 2 failures');
  });
});
