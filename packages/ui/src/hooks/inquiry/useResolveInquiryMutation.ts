/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { useInquiryResolutionEffects } from '@template/ui/hooks/inquiry/useInquiryResolutionEffects';
import { useOptimisticMutation } from '@template/ui/hooks/useOptimisticMutation';
import { apiMutation } from '@template/ui/lib/apiMutation';
import type { InquiryMeta, InquiryResolutionStatus } from '@template/ui/lib/inquiries/queryKeys';
import { queryKeysToInvalidateWhenTargetMutates } from '@template/ui/lib/inquiries/queryKeys';

type ResolveVars = {
  inquiry: InquiryMeta;
  status: InquiryResolutionStatus;
  resolution?: Record<string, unknown>;
  onSuccess?: () => void;
};

export const useResolveInquiryMutation = () => {
  const applyResolutionEffects = useInquiryResolutionEffects();

  return useOptimisticMutation<unknown, Error, ResolveVars>({
    mutationFn: ({ inquiry, status, resolution }: ResolveVars) =>
      apiMutation(sdk.inquiry.resolve)({
        path: { id: inquiry.id },
        body: { ...resolution, status, expectedUpdatedAt: inquiry.updatedAt },
      }),
    targets: ({ inquiry, status }) =>
      queryKeysToInvalidateWhenTargetMutates[inquiry.type](inquiry).map((queryKey) => ({
        queryKey,
        optimisticUpdate: (old: unknown) => {
          const cached = old as { data?: { id: string }[] } | undefined;
          if (!cached?.data) return cached;
          return {
            ...cached,
            data: cached.data.map((inq) => (inq.id === inquiry.id ? { ...inq, status } : inq)),
          };
        },
      })),
    mutationOptions: {
      onSuccess: async (_data, { inquiry, status, onSuccess }) => {
        onSuccess?.();
        await applyResolutionEffects(inquiry, status);
      },
    },
  });
};
