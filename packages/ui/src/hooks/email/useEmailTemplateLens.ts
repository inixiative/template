/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { useQuery } from '@tanstack/react-query';
import type { EmailTemplateReadResponse } from '@template/sdk';
import type { EmailTemplateLens } from '@template/ui/hooks/email/useEmailLens';
import { emailTemplateQueries } from '@template/ui/lib/email/emailTemplateQueries';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';

type EmailTemplate = Pick<EmailTemplateReadResponse['data'], 'id' | 'slug' | 'locale'>;

export const useEmailTemplateLens = (
  context: TenantContext,
  { id, slug, locale }: EmailTemplate,
) => {
  const actorId = useAppStore((state) => state.auth.user?.id);
  const spoofUserEmail = useAppStore((state) => state.auth.spoofUserEmail);
  const spoofingUserEmail = useAppStore((state) => state.auth.spoofingUserEmail);
  const { queryKey, queryFn } = emailTemplateQueries(context).lens({ slug, locale });
  const lens = useQuery({
    queryKey: [...queryKey, { actorId, spoofUserEmail, spoofingUserEmail, id }],
    queryFn,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    meta: { skipErrorToast: true },
  });
  const data = lens.isSuccess && lens.fetchStatus === 'idle' ? lens.data.data : undefined;
  return {
    surface: data && {
      source: data.source as EmailTemplateLens['source'],
      decoration: data.decoration as EmailTemplateLens['decoration'],
    },
    failed: lens.isError,
    refreshing: lens.isSuccess && lens.fetchStatus !== 'idle',
  };
};
