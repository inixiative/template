/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:shared
 */
import type { SourceValues } from '@inixiative/json-rules';
import { fetchSourceValues } from '@template/db';
import type { ScopeRoot } from '@template/email/render/conditionParser';
import { type EmailLens, emailSlotLenses } from '@template/email/rules';

export const fetchSourceValuesOfEmailLens = async (
  lens: EmailLens,
): Promise<[ScopeRoot, SourceValues][]> => {
  const slots = await Promise.all(
    emailSlotLenses(lens).map(async ([root, slot]) =>
      (await fetchSourceValues(slot)).map((values): [ScopeRoot, SourceValues] => [root, values]),
    ),
  );
  return slots.flat();
};
