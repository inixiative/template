/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { type SourceValues, toSourceQueries } from '@inixiative/json-rules';
import { sourceQueryValues } from '@template/db/utils/sourceQueryValues';
import type { RuleLens } from '@template/shared/rules';

/** The options of every source a lens declares. */
export const fetchSourceValues = (lens: RuleLens): Promise<SourceValues[]> =>
  Promise.all(toSourceQueries(lens).map((query) => sourceQueryValues(query, { lens })));
