/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */

import { useInfiniteDataQuery } from '@template/ui/hooks/useInfiniteDataQuery';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailAuthoringQueries } from '@template/ui/lib/email/emailAuthoringQueries';
import type { EmailTemplateListQuery } from '@template/ui/lib/email/emailTemplateContextQueries';
import type { EmailTemplateListRow } from '@template/ui/lib/email/emailTemplateListRow';
import { useEffect } from 'react';

const emailTemplatesListQuery: EmailTemplateListQuery = { pageSize: 1000 };

export const useEmailTemplates = (context: EmailAuthoringContext) => {
  const queries = emailAuthoringQueries(context);
  const { data, queryKey, isLoading, isError, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteDataQuery<EmailTemplateListRow>({
      queryKey: queries.readManyQueryKey(emailTemplatesListQuery),
      queryFn: async (pageParam) => {
        const page = pageParam + 1;
        const { data: templates, pagination } = await queries.readMany({
          query: { ...emailTemplatesListQuery, page },
        });
        return {
          data: templates,
          total: pagination.total,
          nextPage: page < (pagination.totalPages ?? 0) ? page : undefined,
        };
      },
    });
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  return { templates: data, queryKey, isLoading, isError };
};
