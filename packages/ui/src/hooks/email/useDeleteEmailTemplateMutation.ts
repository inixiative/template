/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { emailTemplateContextQueries } from '@template/ui/lib/email/emailTemplateContextQueries';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export const useDeleteEmailTemplateMutation = (context: AuthenticatedContext) => {
  const queryClient = useQueryClient();
  const queries = emailTemplateContextQueries(context);
  return useMutation({
    mutationFn: async (id: string) => {
      await queries.delete({ path: { id } });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queries.readManyQueryKey() }),
  });
};
