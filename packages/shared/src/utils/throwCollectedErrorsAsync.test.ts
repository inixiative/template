import { describe, expect, it } from 'bun:test';
import { throwCollectedErrorsAsync } from '@template/shared/utils';

describe('throwCollectedErrorsAsync', () => {
  it('passes when nothing was collected', async () => {
    await expect(
      throwCollectedErrorsAsync('Invalid config', async () => {}),
    ).resolves.toBeUndefined();
  });

  it('throws every problem under the heading, once the block is done', async () => {
    const validating = throwCollectedErrorsAsync('Invalid config', async (errors) => {
      errors.push('first');
      await Promise.resolve();
      errors.push('second');
    });

    await expect(validating).rejects.toThrow('Invalid config:\nfirst\nsecond');
  });

  it('waits for checks that run side by side', async () => {
    const validating = throwCollectedErrorsAsync('Invalid config', (errors) =>
      Promise.all(['first', 'second'].map(async (problem) => errors.push(problem))),
    );

    await expect(validating).rejects.toThrow('Invalid config:\nfirst\nsecond');
  });

  it('lets an error thrown while collecting through', async () => {
    const validating = throwCollectedErrorsAsync('Invalid config', async (errors) => {
      errors.push('first');
      throw new TypeError('bug');
    });

    await expect(validating).rejects.toThrow(TypeError);
  });
});
