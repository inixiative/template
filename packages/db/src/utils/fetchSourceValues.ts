/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import { type SourceValues, toSourceQueries } from '@inixiative/json-rules';
import type { ModelName } from '@template/db/utils/modelNames';
import { sourceQueryValues } from '@template/db/utils/sourceQueryValues';
import type { RuleLens } from '@template/shared/rules';

export type FetchSourceValuesOptions = {
  whereByModel?: Partial<Record<ModelName, Record<string, unknown>>>;
};

/** The options of every source a lens declares. */
export const fetchSourceValues = (
  lens: RuleLens,
  options?: FetchSourceValuesOptions,
): Promise<SourceValues[]> =>
  Promise.all(
    toSourceQueries(lens).map((query) =>
      sourceQueryValues(query, {
        lens,
        where: options?.whereByModel?.[query.model as ModelName],
      }),
    ),
  );
