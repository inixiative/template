import { describe, expect, it } from 'bun:test';
import { failureOf, throwIfFailures } from '@template/shared/utils';

describe('failureOf', () => {
  it('is undefined when nothing failed', () => {
    expect(failureOf('work failed', [])).toBeUndefined();
  });

  it('is the one error itself when a single task failed', () => {
    const error = new Error('boom');

    expect(failureOf('work failed', [error])).toBe(error);
  });

  it('wraps a single thrown non-error with the context', () => {
    expect(failureOf('work failed', ['boom'])?.message).toBe('work failed: boom');
  });

  it('gathers several failures into one AggregateError that keeps each of them', () => {
    const errors = [new Error('first'), new Error('second')];

    const failure = failureOf('work failed', errors);

    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).errors).toEqual(errors);
    expect(failure?.message).toBe('work failed: 2 failures');
  });
});

describe('throwIfFailures', () => {
  it('returns when nothing failed', () => {
    expect(() => throwIfFailures('work failed', [])).not.toThrow();
  });

  it('throws the failure of the errors', () => {
    expect(() => throwIfFailures('work failed', [new Error('boom')])).toThrow('boom');
  });
});
