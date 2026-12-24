/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import { OrganizationProfilePage } from '@template/ui/pages/OrganizationProfilePage';
import { OrganizationsPage } from '@template/ui/pages/OrganizationsPage';
import { OrganizationUsersPage } from '@template/ui/pages/OrganizationUsersPage';
import { SpaceProfilePage } from '@template/ui/pages/SpaceProfilePage';
import { SpaceTransferInquiryPage } from '@template/ui/pages/SpaceTransferInquiryPage';
import { SpaceUpdateInquiryPage } from '@template/ui/pages/SpaceUpdateInquiryPage';
import { TokensPage } from '@template/ui/pages/TokensPage';
import { WebhooksPage } from '@template/ui/pages/WebhooksPage';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';

type Actor = Awaited<ReturnType<typeof buildActorInSpace>>;
type Scenario = {
  page: (actor: Actor) => ReactElement;
  search: (actor: Actor) => string;
  read: (actor: Actor) => string;
  body?: unknown;
  write: (actor: Actor) => string;
  open?: string;
  field: string;
  typed: string;
  submit: string;
};

const inOrganization = ({ organizationId }: Actor) => `?org=${organizationId}`;
const inSpace = ({ organizationId, spaceId }: Actor) => `?org=${organizationId}&space=${spaceId}`;
const emptyList = paginatedBody([], { pageSize: 10 });
const saved = { data: { name: 'Saved name', slug: 'saved-name' } };

const scenarios: Record<string, Scenario> = {
  'organization profile': {
    page: () => <OrganizationProfilePage />,
    search: inOrganization,
    read: ({ organizationId }) => `/api/v1/organization/${organizationId}/protected`,
    body: saved,
    write: ({ organizationId }) => `PATCH /api/v1/organization/${organizationId}`,
    field: 'Name',
    typed: 'Taken name',
    submit: 'Save Changes',
  },
  'space profile': {
    page: () => <SpaceProfilePage />,
    search: inSpace,
    read: ({ spaceId }) => `/api/v1/space/${spaceId}/protected`,
    body: saved,
    write: ({ spaceId }) => `PATCH /api/v1/space/${spaceId}`,
    field: 'Name',
    typed: 'Taken name',
    submit: 'Save Changes',
  },
  'member invitation': {
    page: ({ organizationId }) => <OrganizationUsersPage organizationId={organizationId} />,
    search: inOrganization,
    read: ({ organizationId }) => `/api/v1/organization/${organizationId}/users`,
    write: ({ organizationId }) => `POST /api/v1/organization/${organizationId}/inquiries`,
    open: 'Invite member',
    field: 'Email Address',
    typed: 'invited@example.com',
    submit: 'Send Invitation',
  },
  'new organization': {
    page: () => <OrganizationsPage />,
    search: () => '',
    read: () => '/api/v1/me/organizations',
    write: () => 'POST /api/v1/organization',
    open: 'Create organization',
    field: 'Organization Name',
    typed: 'Example',
    submit: 'Create',
  },
  'new token': {
    page: () => <TokensPage />,
    search: () => '',
    read: () => '/api/v1/me/tokens',
    write: () => 'POST /api/v1/me/tokens',
    open: 'Create token',
    field: 'Token Name',
    typed: 'CI deploy',
    submit: 'Create Token',
  },
  'new webhook': {
    page: () => <WebhooksPage />,
    search: () => '',
    read: () => '/api/v1/me/webhookSubscriptions',
    write: () => 'POST /api/v1/me/webhookSubscriptions',
    open: 'Create webhook',
    field: 'Endpoint URL',
    typed: 'https://example.com/hook',
    submit: 'Create webhook',
  },
  'space transfer': {
    page: () => <SpaceTransferInquiryPage />,
    search: inSpace,
    read: ({ spaceId }) => `/api/v1/space/${spaceId}/inquiries/sent`,
    write: ({ spaceId }) => `POST /api/v1/space/${spaceId}/inquiries`,
    field: 'Target organization slug',
    typed: 'missing-organization',
    submit: 'Request transfer',
  },
  'space update': {
    page: () => <SpaceUpdateInquiryPage />,
    search: inSpace,
    read: ({ spaceId }) => `/api/v1/space/${spaceId}/inquiries/sent`,
    write: ({ spaceId }) => `POST /api/v1/space/${spaceId}/inquiries`,
    field: 'New name',
    typed: 'Taken name',
    submit: 'Submit request',
  },
};

for (const [name, scenario] of Object.entries(scenarios)) {
  test(`a rejected ${name} leaves the page and what was typed`, async () => {
    const actor = await buildActorInSpace({ organization: 'owner', space: 'owner' });
    let rejected = 0;
    await withPage(
      scenario.page(actor),
      {
        actor,
        path: `/${scenario.search(actor)}`,
        routes: {
          [`GET ${scenario.read(actor)}`]: () => Response.json(scenario.body ?? emptyList),
          'GET /api/v1/organization/example': () =>
            Response.json({ message: 'Not found' }, { status: 404 }),
          [scenario.write(actor)]: () => {
            rejected += 1;
            return Response.json({ message: 'Already taken' }, { status: 409 });
          },
        },
      },
      async ({ queryClient }) => {
        const { open, field, typed, submit } = scenario;
        if (open) fireEvent.click((await screen.findAllByRole('button', { name: open }))[0]);
        const input = await screen.findByLabelText<HTMLInputElement>(field);
        await waitFor(() => expect(input.closest('[inert]')).toBeNull());
        fireEvent.change(screen.getByLabelText(field), { target: { value: typed } });
        const submitButton = () => screen.getAllByRole('button', { name: submit }).at(-1);
        await waitFor(() => expect(submitButton()).toHaveProperty('disabled', false));
        const button = submitButton();
        if (!button) throw new Error('Missing submit button');
        fireEvent.click(button);
        await waitFor(() => expect(rejected).toBe(1));
        await waitFor(() => expect(queryClient.isMutating()).toBe(0));
        expect(screen.getByLabelText<HTMLInputElement>(field).value).toBe(typed);
        await waitFor(() => expect(submitButton()).toHaveProperty('disabled', false));
      },
    );
  });
}
