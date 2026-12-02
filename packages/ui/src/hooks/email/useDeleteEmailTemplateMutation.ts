/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailAuthoringQueries } from '@template/ui/lib/email/emailAuthoringQueries';

export const useDeleteEmailTemplateMutation = (context: EmailAuthoringContext) => {
  const queryClient = useQueryClient();
  const queries = emailAuthoringQueries(context);
  return useMutation({
    mutationFn: async (id: string) => {
      await queries.delete({ path: { id } });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queries.readManyQueryKey() }),
  });
};
