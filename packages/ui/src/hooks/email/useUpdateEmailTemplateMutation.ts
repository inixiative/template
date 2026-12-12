/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { EmailTemplateUpdateData } from '@template/sdk';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailAuthoringQueries } from '@template/ui/lib/email/emailAuthoringQueries';

type UpdateEmailTemplateVariables = { id: string; body: EmailTemplateUpdateData['body'] };

export const useUpdateEmailTemplateMutation = (context: EmailAuthoringContext) => {
  const queryClient = useQueryClient();
  const queries = emailAuthoringQueries(context);
  return useMutation({
    mutationFn: async ({ id, body }: UpdateEmailTemplateVariables) =>
      (await queries.update({ path: { id }, body })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queries.readManyQueryKey() }),
  });
};
