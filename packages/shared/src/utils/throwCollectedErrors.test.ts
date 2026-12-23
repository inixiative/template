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
    await expect(throwCollectedErrors('Invalid config', () => {})).resolves.toBeUndefined();
  });

  it('throws every problem under the heading, once the collecting is done', async () => {
    const refusal = throwCollectedErrors('Invalid config', async (errors) => {
      errors.push('first');
      await Promise.resolve();
      errors.push('second');
    });

    await expect(refusal).rejects.toThrow('Invalid config:\nfirst\nsecond');
  });

  it('throws the error the caller builds from the problems', async () => {
    const problem = { path: 'name', message: 'is required' };

    const refusal = throwCollectedErrors<Problem>(
      (problems) => new ProblemsError(problems),
      (problems) => {
        problems.push(problem);
      },
    );

    await expect(refusal).rejects.toMatchObject({ message: 'has problems', problems: [problem] });
  });

  it('lets an error thrown while collecting through', async () => {
    const refusal = throwCollectedErrors('Invalid config', (errors) => {
      errors.push('first');
      throw new TypeError('bug');
    });

    await expect(refusal).rejects.toThrow(TypeError);
  });
});
