import { describe, expect, it } from 'bun:test';
import { defineDdl, type PostgresTableDdl } from '@inixiative/prisma-ddl/postgresql';
import { ddlChangeSince, replayDdlChanges } from './ddlChange';

const define = (tables: Record<string, PostgresTableDdl>, extensions: string[] = []) =>
  defineDdl({ namespace: 'test', extensions, tables });
const checks = (...names: string[]) =>
  Object.fromEntries(names.map((name) => [name, `"${name}" > 0`]));
const user = (...names: string[]) => define({ User: { checkConstraints: checks(...names) } });

const baseline = ddlChangeSince(null, user('a').definition);
const since = (definition: ReturnType<typeof define>) =>
  ddlChangeSince(replayDdlChanges([baseline]), definition.definition);
// Saved as JSON between migrations.
const replay = (...changes: ReturnType<typeof since>[]) =>
  replayDdlChanges(JSON.parse(JSON.stringify(changes)));

describe('replaying the DDL change each migration saved', () => {
  it('leaves nothing to write after two branches that each added an object merge', () => {
    const merged = replay(baseline, since(user('a', 'b')), since(user('a', 'c')));
    expect(user('a', 'b', 'c').migrationSqlParts(merged)).toEqual({ before: '', after: '' });
  });

  it('keeps an older branch’s drop when a newer one still listed the object', () => {
    const merged = replay(baseline, since(user()), since(user('a', 'c')));
    expect(user('c').migrationSqlParts(merged)).toEqual({ before: '', after: '' });
    expect(user('a', 'c').migrationSqlParts(merged).after).toContain('ixddl_test_User_a');
  });

  it('writes an object again when the migration that added it was deleted', () => {
    const addB = since(user('a', 'b'));
    const addC = ddlChangeSince(replay(baseline, addB), user('a', 'b', 'c').definition);
    const { after } = user('a', 'b', 'c').migrationSqlParts(replay(baseline, addC));
    expect(after).toContain('ixddl_test_User_b');
    expect(after).not.toContain('ixddl_test_User_c');
  });

  it('replaces a changed object whole, and keeps an extension no longer declared', () => {
    const index = {
      expression: 'lower("name")',
      method: 'gin',
      operatorClass: 'gin_trgm_ops',
    } as const;
    const withIndex = (nameLower: object, extensions: string[]) =>
      define({ User: { expressionIndexes: { nameLower } } } as never, extensions);
    const first = ddlChangeSince(null, withIndex(index, ['pg_trgm']).definition);
    const plain = withIndex({ expression: 'lower("name")' }, []);
    const replayed = replay(first, ddlChangeSince(replay(first), plain.definition));
    expect(replayed?.tables).toEqual(plain.definition.tables);
    expect(replayed?.extensions).toEqual(['pg_trgm']);
  });

  it('records no change for a default spelled out, so a deleted migration’s object comes back', () => {
    const index = (options: object, ...names: string[]) =>
      define({
        User: {
          expressionIndexes: { n: { expression: 'lower("email")', ...options } },
          checkConstraints: checks(...names),
        },
      });
    const addIndex = ddlChangeSince(replay(baseline), index({}, 'a').definition);
    const spelledOut = index({ unique: false, where: undefined }, 'a', 'b');
    const addCheck = ddlChangeSince(replay(baseline, addIndex), spelledOut.definition);
    expect(addCheck.objects.map(({ path }) => path)).toEqual([['User', 'checkConstraints', 'b']]);

    const { after } = spelledOut.migrationSqlParts(replay(baseline, addCheck));
    expect(after).toContain('ixddl_test_User_n');

    const makeUnique = ddlChangeSince(
      replay(baseline, addIndex),
      index({ unique: true }, 'a').definition,
    );
    const merged = replay(baseline, addIndex, makeUnique, addCheck);
    expect(index({ unique: true }, 'a', 'b').migrationSqlParts(merged)).toEqual({
      before: '',
      after: '',
    });
  });

  it('records an extension once, however its name is spaced', () => {
    const addExtension = ddlChangeSince(null, define({}, ['pg_trgm']).definition);
    const spaced = define({ User: { checkConstraints: checks('a') } }, [' pg_trgm ']);
    const addCheck = ddlChangeSince(replay(addExtension), spaced.definition);
    expect(addCheck.extensions).toEqual([]);
    expect(spaced.migrationSqlParts(replay(addCheck)).before).toContain('"pg_trgm"');
  });

  it('takes the last change when two branches touched the same object', () => {
    const check = (sql: string) => define({ User: { checkConstraints: { a: sql } } });
    const [older, newer] = [check('"a" > 1'), check('"a" > 2')];
    expect(replay(baseline, since(older), since(newer))?.tables).toEqual(newer.definition.tables);
    expect(replay(baseline, since(user()), since(newer))?.tables).toEqual(newer.definition.tables);
    expect(replay(baseline, since(newer), since(user()))?.tables).toEqual({});
  });

  it('holds one object when a name moved between a check and an exclusion', () => {
    const exclusion = define({
      User: { exclusionConstraints: { a: { elements: ['"a" WITH ='] } } },
    });
    const changedCheck = define({ User: { checkConstraints: { a: '"a" > 2' } } });
    const merged = replay(baseline, since(exclusion), since(changedCheck));
    expect(merged?.tables).toEqual(changedCheck.definition.tables);

    // The older branch made it a check; the newer one's DROP CONSTRAINT takes that check.
    const exclusionBase = ddlChangeSince(null, exclusion.definition);
    const from = (definition: ReturnType<typeof define>) =>
      ddlChangeSince(replay(exclusionBase), definition.definition);
    expect(replay(exclusionBase, from(user('a')), from(user()))?.tables).toEqual({});
  });

  it('keeps names an object prototype also has', () => {
    const odd = define({ toString: { checkConstraints: checks('constructor', 'valueOf') } });
    expect(replay(ddlChangeSince(null, odd.definition))?.tables).toEqual(odd.definition.tables);
  });

  it('has nothing to replay before any migration saved a change', () => {
    expect(replay()).toBeNull();
  });
});
