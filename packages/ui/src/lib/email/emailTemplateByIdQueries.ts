/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { emailTemplateDelete, emailTemplateUpdate } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';

export const emailTemplateByIdQueries = {
  update: apiMutation((opts: Parameters<typeof emailTemplateUpdate>[0]) =>
    emailTemplateUpdate({ ...opts, throwOnError: true }),
  ),
  delete: apiMutation((opts: Parameters<typeof emailTemplateDelete>[0]) =>
    emailTemplateDelete({ ...opts, throwOnError: true }),
  ),
};
