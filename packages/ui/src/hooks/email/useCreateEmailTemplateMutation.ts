/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { MeCreateEmailTemplateData } from '@template/sdk';
import { emailTemplateContextQueries } from '@template/ui/lib/email/emailTemplateContextQueries';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export const useCreateEmailTemplateMutation = (context: AuthenticatedContext) => {
  const queryClient = useQueryClient();
  const queries = emailTemplateContextQueries(context);
  return useMutation({
    mutationFn: async (body: MeCreateEmailTemplateData['body']) =>
      (await queries.create({ body })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queries.readManyQueryKey() }),
  });
};
