import { describe, expect, it } from 'bun:test';
import { throwCollectedErrors } from '@template/shared/utils';

type Problem = { path: string; message: string };

class ProblemsError extends Error {
  constructor(readonly problems: Problem[]) {
    super('has problems');
  }
}

describe('throwCollectedErrors', () => {
  it('passes when nothing was collected', async () => {
    expect(throwCollectedErrors('Invalid config', () => {})).toBeUndefined();
    await expect(throwCollectedErrors('Invalid config', async () => {})).resolves.toBeUndefined();
  });

  it('throws every problem under the heading right away when the block is sync', () => {
    const validate = () =>
      throwCollectedErrors('Invalid config', (errors) => {
        errors.push('first');
        errors.push('second');
      });

    expect(validate).toThrow('Invalid config:\nfirst\nsecond');
  });

  it('rejects with every problem once an async block is done', async () => {
    const validating = throwCollectedErrors('Invalid config', async (errors) => {
      errors.push('first');
      await Promise.resolve();
      errors.push('second');
    });

    await expect(validating).rejects.toThrow('Invalid config:\nfirst\nsecond');
  });

  it('waits for an async block that returns a value', async () => {
    const validating: Promise<void> = throwCollectedErrors('Invalid config', async (errors) =>
      errors.push('first'),
    );

    await expect(validating).rejects.toThrow('Invalid config:\nfirst');
  });

  it('runs a lazy promise, which starts only when awaited', async () => {
    const validating = throwCollectedErrors(
      'Invalid config',
      (errors): PromiseLike<void> => ({
        // biome-ignore lint/suspicious/noThenProperty: a lazy promise is what this proves
        then: (onFulfilled, onRejected) =>
          Promise.resolve()
            .then(() => {
              errors.push('first');
            })
            .then(onFulfilled, onRejected),
      }),
    );

    await expect(validating).rejects.toThrow('Invalid config:\nfirst');
  });

  it('throws the error the caller builds from the problems', () => {
    const problem = { path: 'name', message: 'is required' };
    const validate = () =>
      throwCollectedErrors<Problem>(
        (problems) => new ProblemsError(problems),
        (problems) => {
          problems.push(problem);
        },
      );

    expect(validate).toThrow(expect.objectContaining({ problems: [problem] }));
  });

  it('lets an error thrown while collecting through', async () => {
    const validate = () =>
      throwCollectedErrors('Invalid config', (errors) => {
        errors.push('first');
        if (errors.length) throw new TypeError('bug');
      });
    const validating = throwCollectedErrors('Invalid config', async (errors) => {
      errors.push('first');
      if (errors.length) throw new TypeError('bug');
    });

    expect(validate).toThrow(TypeError);
    await expect(validating).rejects.toThrow(TypeError);
  });
});
