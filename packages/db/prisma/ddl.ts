/**
 * @atlas
 * @kind config
 * @partOf infrastructure:prisma
 * @uses none
 */
import { engineGlobals } from '@inixiative/globals';
import { defineDdl } from '@inixiative/prisma-ddl/postgresql';

engineGlobals.set('prismaDdl.concurrentIndexes', true);

export const ddl = defineDdl({
  namespace: 'template',
  extensions: ['pg_trgm'],
  tables: {},
});
