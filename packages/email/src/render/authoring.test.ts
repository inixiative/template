/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';

describe('authoring browser bundle', () => {
  it('bundles for browser target without pulling in Node, Prisma, or MJML server dependencies', async () => {
    const result = await Bun.build({
      entrypoints: [join(import.meta.dir, 'authoring.ts')],
      target: 'browser',
    });

    expect(result.success).toBe(true);
    expect(result.outputs.length).toBeGreaterThan(0);
  });
});
