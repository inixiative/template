/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { useInfiniteDataQuery } from '@template/ui/hooks/useInfiniteDataQuery';
import {
  type EmailTemplateListQuery,
  emailTemplateContextQueries,
} from '@template/ui/lib/email/emailTemplateContextQueries';
import type { EmailTemplateListRow } from '@template/ui/lib/email/emailTemplateListRow';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useEffect } from 'react';

const emailTemplatesListQuery: EmailTemplateListQuery = { pageSize: 1000 };

export const useEmailTemplates = (context: AuthenticatedContext) => {
  const queries = emailTemplateContextQueries(context);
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
