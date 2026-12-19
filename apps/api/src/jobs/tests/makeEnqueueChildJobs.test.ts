import { expect, it } from 'bun:test';
import { makeEnqueueChildJobs } from '#/jobs/makeEnqueueChildJobs';

it('awaits each child and its nested work in an inline test run', async () => {
  const order: string[] = [];
  const enqueueLeaves = makeEnqueueChildJobs(async () => {
    await Promise.resolve();
    order.push('leaf');
  });
  const enqueueBranches = makeEnqueueChildJobs(async () => {
    order.push('start');
    await enqueueLeaves('refreshRollingCacheTarget', [{ name: 'cache', key: 'leaf', target: {} }]);
    order.push('finish');
  });
  await enqueueBranches('refreshRollingCache', [{ name: 'one' }, { name: 'two' }]);
  expect(order).toEqual(['start', 'leaf', 'finish', 'start', 'leaf', 'finish']);
});
