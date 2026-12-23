import type {
  buildOrganization,
  buildOrganizationUser,
  buildSpace,
  buildSpaceUser,
  buildUser,
} from '@template/db/test';
import type { MeReadResponses } from '@template/sdk';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { keyBy } from 'lodash-es';

type MePayload = MeReadResponses[200]['data'];

export const installRealSession = async (opts: {
  user: ReturnType<Awaited<ReturnType<typeof buildUser>>['entity']['__serialize']>;
  organizations?: Array<
    ReturnType<Awaited<ReturnType<typeof buildOrganization>>['entity']['__serialize']>
  >;
  organizationUsers?: Array<
    ReturnType<Awaited<ReturnType<typeof buildOrganizationUser>>['entity']['__serialize']>
  >;
  spaces?: Array<ReturnType<Awaited<ReturnType<typeof buildSpace>>['entity']['__serialize']>>;
  spaceUsers?: Array<
    ReturnType<Awaited<ReturnType<typeof buildSpaceUser>>['entity']['__serialize']>
  >;
  context: AuthenticatedContext;
}) => {
  const organizations = opts.organizations ?? [];
  const organizationUsers = opts.organizationUsers ?? [];
  const spaces = opts.spaces ?? [];
  const spaceUsers = opts.spaceUsers ?? [];

  const me = {
    ...opts.user,
    organizations,
    organizationUsers,
    spaces,
    spaceUsers,
  } as unknown as MePayload;

  useAppStore.setState((state) => ({
    auth: {
      ...state.auth,
      user: opts.user as unknown as typeof state.auth.user,
      organizations: keyBy(organizations, 'id') as unknown as typeof state.auth.organizations,
      organizationUsers: keyBy(
        organizationUsers,
        'organizationId',
      ) as unknown as typeof state.auth.organizationUsers,
      spaces: keyBy(spaces, 'id') as unknown as typeof state.auth.spaces,
      spaceUsers: keyBy(spaceUsers, 'spaceId') as unknown as typeof state.auth.spaceUsers,
      isAuthenticated: true,
    },
    tenant: { ...state.tenant, context: opts.context },
  }));

  await useAppStore.getState().permissions.installPermissionsForUser(me);
};
