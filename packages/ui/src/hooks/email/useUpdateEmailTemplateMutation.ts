/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { EmailTemplateUpdateData } from '@template/sdk';
import { emailTemplateContextQueries } from '@template/ui/lib/email/emailTemplateContextQueries';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

type UpdateEmailTemplateVariables = { id: string; body: EmailTemplateUpdateData['body'] };

export const useUpdateEmailTemplateMutation = (context: AuthenticatedContext) => {
  const queryClient = useQueryClient();
  const queries = emailTemplateContextQueries(context);
  return useMutation({
    mutationFn: async ({ id, body }: UpdateEmailTemplateVariables) =>
      (await queries.update({ path: { id }, body })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queries.readManyQueryKey() }),
  });
};
