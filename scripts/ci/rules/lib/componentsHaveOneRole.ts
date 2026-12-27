#!/usr/bin/env bun
/**
 * Detector for the components-have-one-role CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/componentsHaveOneRole.ts
 *
 * A front-end component's `@kind` has `component` and exactly one of `componentPrimitive`,
 * `componentSection` and `componentShell` (docs/claude/FRONTEND/COMPONENTS.md, Component roles).
 * A page's is `page` alone. The folder decides first: a `.tsx` in `components` or `typeComponents`
 * is a component, and one in packages/ui/src/pages or an app's `routes` is a page. Elsewhere the
 * header decides.
 *
 * Out of scope: tests.
 */
import { COMMENT_STYLES, parseAtlasBlock } from '@inixiative/atlas';
import {
  applyExemptionsAndBaselineThenExit,
  fetchSource,
  isTestFile,
  lineAt,
  listFiles,
  type Violation,
} from './ciRuleRunner';

const FRONT_END = /^(packages\/ui\/src|apps\/[^/]+\/app)\//;
const COMPONENT_FILE = /\/(components|typeComponents)\/.*\.tsx$/;
const PAGE_FILE = /^(packages\/ui\/src\/pages|apps\/[^/]+\/app\/routes)\/.*\.tsx$/;
const ROLES = new Set(['componentPrimitive', 'componentSection', 'componentShell']);

const violations: Violation[] = [];

for (const file of listFiles(['apps', 'packages/ui/src'], /\.tsx?$/)) {
  if (!FRONT_END.test(file) || isTestFile(file)) continue;
  const source = fetchSource(file);
  const kinds = parseAtlasBlock(source, COMMENT_STYLES.c)?.kind ?? [];
  const found = kinds.join(', ') || 'none';
  const report = (expected: string) =>
    violations.push({
      file,
      line: lineAt(source, source.indexOf('@kind')),
      key: found,
      detail: `${expected}, found \`${found}\``,
    });

  if (PAGE_FILE.test(file) || kinds.includes('page')) {
    if (kinds.join() !== 'page') report('a page is `page` alone');
    continue;
  }
  const roles = kinds.filter((kind) => ROLES.has(kind));
  const isComponent = kinds.includes('component');
  if (!isComponent && roles.length === 0 && !COMPONENT_FILE.test(file)) continue;
  if (!isComponent || roles.length !== 1) report('a component is `component` and exactly one role');
}

applyExemptionsAndBaselineThenExit({
  rule: 'components-have-one-role',
  violations,
  failureExplanationLines: [
    'Components without exactly one role, or pages that have one. The roles are componentPrimitive,',
    'componentSection and componentShell: docs/claude/FRONTEND/COMPONENTS.md (Component roles).',
  ],
  passMessage: 'Every component has exactly one role.',
});
