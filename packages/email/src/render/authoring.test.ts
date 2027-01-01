/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';

describe('authoring browser bundle', () => {
  it('bundles authoring and lightweight MJML leaf entrypoints for browser target without server deps', async () => {
    for (const entrypoint of ['authoring.ts', 'mjmlNesting.ts', 'locate/locateMjmlParentAt.ts']) {
      const result = await Bun.build({
        entrypoints: [join(import.meta.dir, entrypoint)],
        target: 'browser',
      });

      expect(result.success).toBe(true);
      expect(result.outputs.length).toBeGreaterThan(0);
    }
  });
});
