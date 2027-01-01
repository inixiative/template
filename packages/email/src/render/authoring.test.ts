/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';

const FORBIDDEN_INPUT_PATH =
  /(?:^node:|\/packages\/db\/|\/node_modules\/.*\/(?:@prisma|mjml|mjml-core|node-html-parser|resend)\/)/;

describe('authoring browser bundle', () => {
  it('bundles authoring and lightweight MJML leaf entrypoints without Node, DB, or MJML server deps', async () => {
    for (const entrypoint of ['authoring.ts', 'mjmlNesting.ts', 'locate/locateMjmlParentAt.ts']) {
      const result = await Bun.build({
        entrypoints: [join(import.meta.dir, entrypoint)],
        target: 'browser',
        metafile: true,
      });

      expect(result.success).toBe(true);
      expect(result.outputs.length).toBeGreaterThan(0);

      const inputPaths = Object.keys(result.metafile?.inputs ?? {});
      expect(inputPaths.length).toBeGreaterThan(0);
      for (const inputPath of inputPaths) {
        expect(inputPath).not.toMatch(FORBIDDEN_INPUT_PATH);
      }

      const bundleCode = (await result.outputs[0]?.text()) ?? '';
      expect(bundleCode).not.toMatch(/from\s*["']node:|require\(["']node:/);
    }
  });
});
