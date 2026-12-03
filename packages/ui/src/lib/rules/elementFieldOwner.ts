/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { RuleBuilderSource } from '@inixiative/rules-builder';

export const elementFieldOwner = (
  source: RuleBuilderSource | undefined,
  elementModel: string | undefined,
  path: string,
): { model: string; field: string } | undefined => {
  const segments = path.split('.');
  const field = segments.pop();
  if (!field || !elementModel) return undefined;
  let model = elementModel;
  for (const segment of segments) {
    const hop = source?.maps?.[source.mapName]?.models?.[model]?.fields?.[segment];
    const type = hop && typeof hop === 'object' && 'type' in hop ? hop.type : undefined;
    if (typeof type !== 'string') return undefined;
    model = type;
  }
  return { model, field };
};
