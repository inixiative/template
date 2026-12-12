/**
 * @atlas
 * @kind constructor
 * @constructs queryFn
 * @partOf primitive:ui
 * @uses infrastructure:prisma, primitive:sdk
 */
import { nestIncludedRelations } from '@template/db/utils/nestIncludedRelations';
import type { InquiryItem } from '@template/sdk';
import type { QuerySlot } from '@template/ui/lib/makeContextQueries';

export const inquiryQuery = <T extends { data: InquiryItem[] }>(
  slot: QuerySlot<T>,
): QuerySlot<T> => ({
  ...slot,
  queryFn: async (context) => {
    const result = await slot.queryFn(context);
    const data = result.data.map((row) => nestIncludedRelations('Inquiry', row));
    return { ...result, data };
  },
});
