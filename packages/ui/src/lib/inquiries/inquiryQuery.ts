/**
 * @atlas
 * @kind constructor
 * @constructs queryFn
 * @partOf primitive:ui
 * @uses primitive:authz, primitive:sdk
 */
import { hydrateFromIncludes } from '@template/permissions/rebac/hydrateFromIncludes';
import type { InquiryItem } from '@template/sdk';
import type { QuerySlot } from '@template/ui/lib/makeContextQueries';

export const inquiryQuery = <T extends { data: InquiryItem[] }>(
  slot: QuerySlot<T>,
): QuerySlot<T> => ({
  ...slot,
  queryFn: async (context) => {
    const result = await slot.queryFn(context);
    const data = await Promise.all(result.data.map((row) => hydrateFromIncludes('Inquiry', row)));
    return { ...result, data };
  },
});
