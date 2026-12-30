#!/usr/bin/env bun
/**
 * Detector for the one-permission-check-path CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/onePermissionCheckPath.ts [--write-baseline]
 *
 * Enforces AUTH-016 (one path to a permission check) across non-test code:
 * 1. No `as HydratedRecord` / `as unknown as HydratedRecord` (or `<HydratedRecord>`) casts outside
 *    `packages/db/src/hydrate/hydrate.ts` — `hydrate`, `hydrateMany`, and `check` accept
 *    `Record<string, unknown>`.
 * 2. No hand-rolled `{ id: '' }` pseudo-record literals outside `packages/db/src/utils/pseudoRecord.ts`
 *    — build unsaved pseudo-records with `pseudoRecord(model, fields)` (or
 *    `validatePseudoRecordPermission` / `validatePseudoRecordsPermission` on the API).
 * 3. No manual `hydrate*ForPermissions(...)` + `*.check(...)` pairing outside
 *    `packages/ui/src/lib/hydrateAndCheckPermission.ts` — frontend callers standardize on
 *    `hydrateAndCheckPermission(...)`.
 */
import ts from 'typescript';
import {
  applyExemptionsAndBaselineThenExit,
  fetchSource,
  isTestFile,
  lineAt,
  listFiles,
  type Violation,
} from './ciRuleRunner';
import {
  callNameOf,
  enclosingDeclarationName,
  parseTsxSource,
  propertyNameText,
  stringLiteralText,
} from './tsAst';

const HYDRATE_PRIMITIVE = 'packages/db/src/hydrate/hydrate.ts';
const PSEUDO_RECORD_PRIMITIVE = 'packages/db/src/utils/pseudoRecord.ts';
const HYDRATE_AND_CHECK_PRIMITIVE = 'packages/ui/src/lib/hydrateAndCheckPermission.ts';

const PREFILTER = /HydratedRecord|ForPermissions|\bid\b/;
const CHECK_CALL_NAMES = new Set(['check', 'canActOnRecordIfPresent']);

const typeContainsHydratedRecord = (node: ts.TypeNode): boolean => {
  let found = false;
  const walk = (current: ts.Node) => {
    if (found) return;
    if (ts.isTypeReferenceNode(current)) {
      const name = ts.isIdentifier(current.typeName)
        ? current.typeName.text
        : current.typeName.right.text;
      if (name === 'HydratedRecord') {
        found = true;
        return;
      }
    }
    ts.forEachChild(current, walk);
  };
  walk(node);
  return found;
};

const violations: Violation[] = [];

for (const file of listFiles(['apps', 'packages'], /\.tsx?$/)) {
  if (isTestFile(file)) continue;
  const source = fetchSource(file);
  if (!PREFILTER.test(source)) continue;

  const sourceFile = parseTsxSource(file, source);
  const hydrateForPermissionsCalls: { node: ts.CallExpression; name: string }[] = [];
  let hasCheckCall = false;

  const visit = (node: ts.Node) => {
    // 1. Refuse `as ...HydratedRecord...` and `<...HydratedRecord...>` type assertions
    if (
      file !== HYDRATE_PRIMITIVE &&
      (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) &&
      typeContainsHydratedRecord(node.type)
    ) {
      const line = lineAt(source, node.getStart(sourceFile));
      const scope = enclosingDeclarationName(node, sourceFile);
      violations.push({
        file,
        line,
        key: `hydrated-record-cast: ${scope}`,
        detail:
          'cast to HydratedRecord; hydrate(), hydrateMany(), and check() accept Record<string, unknown> directly',
      });
    }

    // 2. Refuse literal `{ id: '' }` pseudo-record properties outside pseudoRecord.ts
    if (
      file !== PSEUDO_RECORD_PRIMITIVE &&
      ts.isPropertyAssignment(node) &&
      ts.isObjectLiteralExpression(node.parent) &&
      propertyNameText(node.name) === 'id' &&
      stringLiteralText(node.initializer) === ''
    ) {
      const line = lineAt(source, node.getStart(sourceFile));
      const scope = enclosingDeclarationName(node, sourceFile);
      violations.push({
        file,
        line,
        key: `empty-id-literal: ${scope}`,
        detail:
          "literal `id: ''` pseudo-record; use pseudoRecord(model, fields) (or validatePseudoRecordPermission / validatePseudoRecordsPermission)",
      });
    }

    // 3. Track `hydrate*ForPermissions(...)` and `.check(...)` / `canActOnRecordIfPresent(...)` calls
    if (ts.isCallExpression(node)) {
      const calleeName = callNameOf(node);
      if (calleeName && /^hydrate\w*ForPermissions$/.test(calleeName)) {
        hydrateForPermissionsCalls.push({ node, name: calleeName });
      } else if (calleeName && CHECK_CALL_NAMES.has(calleeName)) {
        hasCheckCall = true;
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);

  if (
    file !== HYDRATE_AND_CHECK_PRIMITIVE &&
    hasCheckCall &&
    hydrateForPermissionsCalls.length > 0
  ) {
    for (const { node, name } of hydrateForPermissionsCalls) {
      const line = lineAt(source, node.getStart(sourceFile));
      const scope = enclosingDeclarationName(node, sourceFile);
      violations.push({
        file,
        line,
        key: `manual-hydrate-and-check: ${name} in ${scope}`,
        detail: `manual ${name}() paired with check(); use hydrateAndCheckPermission() instead`,
      });
    }
  }
}

applyExemptionsAndBaselineThenExit({
  rule: 'one-permission-check-path',
  violations,
  failureExplanationLines: [
    'Permission checks must go through the single canonical path (AUTH-016):',
    '  - Never cast to `HydratedRecord` (`hydrate`, `hydrateMany`, and `check` accept `Record<string, unknown>`).',
    "  - Never hand-roll `{ id: '' }` pseudo-records; use `pseudoRecord(model, fields)` (or `validatePseudoRecordPermission` / `validatePseudoRecordsPermission` on the API).",
    '  - On the frontend, call `hydrateAndCheckPermission(...)` rather than manually pairing `hydrate*ForPermissions(...)` with `permissions.check(...)`.',
  ],
  passMessage: 'All permission checks follow the single canonical path.',
});
