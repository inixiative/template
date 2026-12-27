/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import {
  db,
  type RuleReferenceRow,
  ruleReferenceTargets,
  wherePolymorphicPartyIsOneOf,
} from '@template/db';
import type { RuleReference } from '@template/shared/rules';
import { uniqBy } from 'es-toolkit';

export const fetchExistingTargetsOfComposedTemplate = async (
  templateId: string,
  componentIds: readonly string[],
): Promise<RuleReference[]> => {
  const edges = (await db.ruleReference.findMany({
    where: wherePolymorphicPartyIsOneOf('RuleReference', 'sourceModel', [
      { model: 'EmailTemplate', id: templateId },
      ...componentIds.map((id) => ({ model: 'EmailComponent', id })),
    ]),
  })) as RuleReferenceRow[];
  return uniqBy(
    ruleReferenceTargets(edges).filter((target) => target.state === 'existing'),
    (item) => item.key,
  ).map(({ model, id }) => ({ model, id }));
};
