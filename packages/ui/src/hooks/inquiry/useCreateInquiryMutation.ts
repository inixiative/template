/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import {
  createOptimisticListTarget,
  OPTIMISTIC_LIST_ITEM_ID,
  useOptimisticMutation,
} from '@template/ui/hooks/useOptimisticMutation';
import type { InquiryMeta } from '@template/ui/lib/inquiries/queryKeys';
import { queryKeysToInvalidateWhenSourceMutates } from '@template/ui/lib/inquiries/queryKeys';

type CreateVars = {
  inquiry: Omit<InquiryMeta, 'id' | 'updatedAt'>;
  call: () => Promise<unknown>;
  optimisticItem: Record<string, unknown>;
  onSuccess?: () => void;
};

export const useCreateInquiryMutation = () => {
  return useOptimisticMutation<unknown, Error, CreateVars>({
    mutationFn: ({ call }) => call(),
    targets: ({ inquiry, optimisticItem }) => {
      const meta: InquiryMeta = { ...inquiry, id: OPTIMISTIC_LIST_ITEM_ID, updatedAt: '' };
      return queryKeysToInvalidateWhenSourceMutates[inquiry.type](meta).map((queryKey) =>
        createOptimisticListTarget({
          queryKey,
          operation: 'create',
          optimisticExtras: optimisticItem,
        }),
      );
    },
    mutationOptions: {
      onSuccess: (_data, variables) => {
        variables.onSuccess?.();
      },
    },
  });
};
