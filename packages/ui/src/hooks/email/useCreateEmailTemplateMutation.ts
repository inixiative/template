/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { MeCreateEmailTemplateData } from '@template/sdk';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailAuthoringQueries } from '@template/ui/lib/email/emailAuthoringQueries';

export const useCreateEmailTemplateMutation = (context: EmailAuthoringContext) => {
  const queryClient = useQueryClient();
  const queries = emailAuthoringQueries(context);
  return useMutation({
    mutationFn: async (body: MeCreateEmailTemplateData['body']) =>
      (await queries.create({ body })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queries.readManyQueryKey() }),
  });
};
