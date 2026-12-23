import { describe, expect, it } from 'bun:test';
import { throwCollectedErrors } from '@template/shared/utils';

type Problem = { path: string; message: string };

class ProblemsError extends Error {
  constructor(readonly problems: Problem[]) {
    super('has problems');
  }
}

describe('throwCollectedErrors', () => {
  it('passes when nothing was collected', () => {
    expect(() => throwCollectedErrors('Invalid config', () => {})).not.toThrow();
  });

  it('throws every problem under the heading', () => {
    const validate = () =>
      throwCollectedErrors('Invalid config', (errors) => {
        errors.push('first');
        errors.push('second');
      });

    expect(validate).toThrow('Invalid config:\nfirst\nsecond');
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

  it('lets an error thrown while collecting through', () => {
    const validate = () =>
      throwCollectedErrors('Invalid config', (errors) => {
        errors.push('first');
        if (errors.length) throw new TypeError('bug');
      });

    expect(validate).toThrow(TypeError);
  });

  it('does not compile with an async block, whose problems it would miss', () => {
    const validate = () =>
      // @ts-expect-error an async block belongs to throwCollectedErrorsAsync
      throwCollectedErrors('Invalid config', async (errors) => {
        await Promise.resolve();
        errors.push('missed');
      });

    expect(validate).not.toThrow();
  });
});
