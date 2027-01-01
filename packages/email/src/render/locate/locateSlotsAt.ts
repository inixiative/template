/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  type EnclosingSlot,
  scanBlockTagStack,
} from '@template/email/render/locate/scanBlockTagStack';

export type { EnclosingSlot };

export const locateSlotsAt = (content: string, offset: number): EnclosingSlot[] =>
  scanBlockTagStack(content, offset).flatMap((entry) =>
    entry.kind === 'slot'
      ? [{ name: entry.name, isDefault: entry.isDefault, from: entry.from, to: entry.to }]
      : [],
  );
