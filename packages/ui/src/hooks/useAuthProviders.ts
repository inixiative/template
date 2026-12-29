/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { useQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import {
  type AuthProviderReadManyResponses,
  type OrganizationReadAuthProviderResponses,
  sdk,
} from '@template/sdk';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';

type PlatformProvider = AuthProviderReadManyResponses[200]['data'][number];
type OrgProvider = OrganizationReadAuthProviderResponses[200]['data']['organization'][number];
export type AuthProvider = PlatformProvider | OrgProvider;

export const useAuthProviders = () => {
  const search = useSearch({ strict: false }) as { org?: string };
  const organizationId = search.org;

  const platformQuery = useQuery({
    ...apiQueryOptions(sdk.authProvider.readMany),
    enabled: !organizationId,
    meta: { public: true },
    retry: 2,
  });

  const organizationQuery = useQuery({
    ...apiQueryOptions(sdk.organization.authProvider.read, {
      path: { id: organizationId ?? '' },
    }),
    enabled: !!organizationId,
    retry: 2,
  });

  const platformProviders: AuthProvider[] = platformQuery.data?.data ?? [];
  const organizationProviders: AuthProvider[] = organizationQuery.data?.data
    ? [...organizationQuery.data.data.platform, ...organizationQuery.data.data.organization]
    : [];

  return {
    providers: organizationId ? organizationProviders : platformProviders,
    isLoading: platformQuery.isLoading || organizationQuery.isLoading,
    error: platformQuery.error ?? organizationQuery.error,
  };
};
