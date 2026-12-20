/**
 * @atlas
 * @kind config
 * @partOf infrastructure:prisma
 * @uses none
 */
import { defineDdl } from '@inixiative/prisma-ddl/postgresql';

export const ddl = defineDdl({
  namespace: 'template',
  extensions: ['pg_trgm'],
  tables: {},
});
