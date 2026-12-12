/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { inquirySend } from '@template/sdk';
import { useOptimisticMutation } from '@template/ui/hooks/useOptimisticMutation';
import { apiMutation } from '@template/ui/lib/apiMutation';
import type { InquiryMeta } from '@template/ui/lib/inquiries/queryKeys';
import { queryKeysToInvalidateWhenSourceMutates } from '@template/ui/lib/inquiries/queryKeys';

export const useSendInquiryMutation = () => {
  return useOptimisticMutation<unknown, Error, InquiryMeta>({
    mutationFn: (inquiry: InquiryMeta) =>
      apiMutation(inquirySend<true>)({
        path: { id: inquiry.id },
        body: { expectedUpdatedAt: inquiry.updatedAt },
      }),
    targets: (inquiry) =>
      queryKeysToInvalidateWhenSourceMutates[inquiry.type](inquiry).map((queryKey) => ({
        queryKey,
        optimisticUpdate: (old: unknown) => {
          const cached = old as { data?: { id: string }[] } | undefined;
          if (!cached?.data) return cached;
          return {
            ...cached,
            data: cached.data.map((inq) =>
              inq.id === inquiry.id ? { ...inq, status: 'sent' } : inq,
            ),
          };
        },
      })),
  });
};
