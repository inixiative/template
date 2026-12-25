import { describe, expect, it } from 'bun:test';
import { runAllWithConcurrencyLimit } from '@template/shared/utils/runAllWithConcurrencyLimit';

describe('runAllWithConcurrencyLimit', () => {
  it('executes all functions and returns results in order', async () => {
    const fns = [async () => 1, async () => 2, async () => 3];
    const results = await runAllWithConcurrencyLimit(fns);
    expect(results).toEqual([1, 2, 3]);
  });

  it('respects concurrency limit', async () => {
    let running = 0;
    let maxRunning = 0;

    const createFn = (id: number) => async () => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((r) => setTimeout(r, 50));
      running--;
      return id;
    };

    const fns = Array.from({ length: 10 }, (_, i) => createFn(i));
    const results = await runAllWithConcurrencyLimit(fns, 3);

    expect(results).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(maxRunning).toBe(3);
  });

  it.each([10, undefined])('runs all five in parallel with a limit of %p', async (concurrency) => {
    let running = 0;
    let maxRunning = 0;

    const createFn = () => async () => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((r) => setTimeout(r, 10));
      running--;
      return 1;
    };

    const fns = Array.from({ length: 5 }, createFn);
    await runAllWithConcurrencyLimit(fns, concurrency);

    expect(maxRunning).toBe(5);
  });
});
