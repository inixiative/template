/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */

import { useAllPages } from '@template/ui/hooks/useAllPages';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailAuthoringQueries } from '@template/ui/lib/email/emailAuthoringQueries';
import type { EmailTemplateListRow } from '@template/ui/lib/email/emailTemplateListRow';
import type { EmailTemplateListQuery } from '@template/ui/lib/email/emailTemplateOwnerQueries';

const emailTemplatesListQuery: EmailTemplateListQuery = { pageSize: 1000 };

export const useEmailTemplates = (context: EmailAuthoringContext) => {
  const queries = emailAuthoringQueries(context);
  const { data, queryKey, isLoading, isError } = useAllPages<EmailTemplateListRow>(
    queries.readManyQueryKey(emailTemplatesListQuery),
    (page) => queries.readMany({ query: { ...emailTemplatesListQuery, page } }),
  );
  return { templates: data, queryKey, isLoading, isError };
};
