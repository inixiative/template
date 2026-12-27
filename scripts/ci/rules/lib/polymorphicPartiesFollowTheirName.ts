#!/usr/bin/env bun
/**
 * Detector for the polymorphic-parties-follow-their-name CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/polymorphicPartiesFollowTheirName.ts
 *
 * Every party registered in packages/db/src/registries/falsePolymorphism.ts is named by its discriminator,
 * `<party>Model`, and every column it uses says so:
 * - a party other than `owner` prefixes each key column with its name (`resourceUserId`, `senderSpaceId`);
 * - `owner` keys on the tenancy columns only (organizationId, spaceId, userId, and the delegate owners'
 *   integrationId, projectId), the names every model uses for the tenant a row lives in;
 * - a lowercase value (`default`, `admin`, `platform`) names no row and has no key columns; a PascalCase
 *   value is a model and has at least one;
 * - a `dualPolymorphismId` is `<party>Id`, and a Prisma model with a `<party>Id` column beside a registered
 *   `<party>Model` declares it as the party's dual polymorphism id.
 * Why (Aron 2026-11-19, R-2026-12-26-15): one rule for every party, so a reader and the party adapter can
 * derive a party's columns from its name instead of learning each model's exceptions.
 */
import { applyExemptionsAndBaselineThenExit, type Violation } from './ciRuleRunner';
import { POLYMORPHISM_REGISTRY, readPolymorphicParties, readPrismaModels } from './schemaSources';

const TENANCY_COLUMNS = new Set([
  'organizationId',
  'spaceId',
  'userId',
  'integrationId',
  'projectId',
]);

const prismaColumnsByModel = (): Map<string, Set<string>> =>
  new Map(
    readPrismaModels().map(({ name, body }) => [
      name,
      new Set([...body.matchAll(/^[ \t]*(\w+)[ \t]+\w/gm)].map(([, column]) => column ?? '')),
    ]),
  );

const capitalize = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

const { parties: registeredParties, unreadable } = readPolymorphicParties();
const violations: Violation[] = [...unreadable];
const columnsByModel = prismaColumnsByModel();

for (const party of registeredParties) {
  const report = (key: string, detail: string) =>
    violations.push({
      file: POLYMORPHISM_REGISTRY,
      line: party.line,
      key: `${party.model}.${party.field}${key}`,
      detail,
    });
  if (!party.field.endsWith('Model') || party.field === 'Model') {
    report('', `${party.model}.${party.field} is a party's discriminator; name it <party>Model`);
    continue;
  }
  const partyName = party.field.slice(0, -'Model'.length);
  for (const { value, keys } of party.arms) {
    const isPseudoRow = value.charAt(0) === value.charAt(0).toLowerCase();
    if (isPseudoRow && keys.length > 0)
      report(
        `.${value}`,
        `${party.model}.${party.field}=${value} is lowercase, so it names no row; give it no key columns`,
      );
    if (!isPseudoRow && keys.length === 0)
      report(
        `.${value}`,
        `${party.model}.${party.field}=${value} is a model; give it the key columns it points through`,
      );
    for (const key of keys) {
      if (
        partyName === 'owner'
          ? !TENANCY_COLUMNS.has(key)
          : !key.startsWith(partyName) ||
            key.charAt(partyName.length) !== key.charAt(partyName.length).toUpperCase()
      )
        report(
          `.${value}.${key}`,
          partyName === 'owner'
            ? `${party.model}.ownerModel=${value} keys on ${key}; an owner keys on tenancy columns only (${[...TENANCY_COLUMNS].join(', ')})`
            : `${party.model}.${party.field}=${value} keys on ${key}; name it ${partyName}${capitalize(key)}`,
        );
    }
  }
  const dualColumn = `${partyName}Id`;
  if (party.dualPolymorphismId && party.dualPolymorphismId !== dualColumn)
    report(
      '.dualPolymorphismId',
      `${party.model}.${party.field}'s dual polymorphism id is ${party.dualPolymorphismId}; name it ${dualColumn}`,
    );
  if (!party.dualPolymorphismId && columnsByModel.get(party.model)?.has(dualColumn))
    report(
      '.dualPolymorphismId',
      `${party.model} has ${dualColumn} beside ${party.field}; register it as the party's dualPolymorphismId`,
    );
}

applyExemptionsAndBaselineThenExit({
  rule: 'polymorphic-parties-follow-their-name',
  violations,
  failureExplanationLines: [
    'A polymorphic party whose columns do not follow its name. Each party is <party>Model; its key columns',
    'are <party><Column> (owner alone keys on the tenancy columns); lowercase values have no keys and models',
    'do; its dual polymorphism id is <party>Id, declared in the registry exactly when Prisma has the column.',
  ],
  passMessage: 'Every polymorphic party follows its name.',
});
