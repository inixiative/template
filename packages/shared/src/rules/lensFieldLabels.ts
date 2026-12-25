/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import type { Lens, LensNarrowing } from '@inixiative/json-rules';
import { lensFields } from '@template/shared/rules/lensFields';
import { RULE_FIELD_LABELS } from '@template/shared/rules/ruleFieldLabels';
import { pick } from 'es-toolkit';

/** The names in `RULE_FIELD_LABELS` for what this lens shows. A decoration naming a field its lens hides is invalid. */
export const lensFieldLabels = (lens: Lens | LensNarrowing): typeof RULE_FIELD_LABELS =>
  pick(
    RULE_FIELD_LABELS,
    lensFields(lens).flatMap(({ path, model, type }) => [
      model,
      `${model}.${path.split('.').at(-1)}`,
      type,
    ]),
  );
