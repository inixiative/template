/**
 * @atlas
 * @kind constants
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { HardDeletedOnTombstone } from '@template/db';

const EXCLUDED_IMPACT_MODEL_LIST: readonly HardDeletedOnTombstone[] = [
  'ArtifactAncestor',
  'ArtifactEffectivePermission',
  'ArtifactPlacement',
  'RuleReference',
  'WebhookEvent',
];

export const EXCLUDED_IMPACT_MODELS: ReadonlySet<string> = new Set(EXCLUDED_IMPACT_MODEL_LIST);
