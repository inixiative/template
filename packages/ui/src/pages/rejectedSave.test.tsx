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
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';

type Actor = Awaited<ReturnType<typeof buildActorInSpace>>;
type Scenario = {
  page: (actor: Actor) => ReactElement;
  urlSearch: (actor: Actor) => string;
  readPath: (actor: Actor) => string;
  readResponse?: unknown;
  saveRoute: (actor: Actor) => string;
  openButton?: string;
  pendingRow?: boolean;
  fieldLabel: string;
  typedValue: string;
  submitButton: string;
};

const inOrganization = ({ organizationId }: Actor) => `?org=${organizationId}`;
const inSpace = ({ organizationId, spaceId }: Actor) => `?org=${organizationId}&space=${spaceId}`;
const emptyList = paginatedBody([], { pageSize: 10 });
const saved = { data: { name: 'Saved name', slug: 'saved-name' } };

const scenarios: Record<string, Scenario> = {
  'organization profile': {
    page: () => <OrganizationProfilePage />,
    urlSearch: inOrganization,
    readPath: ({ organizationId }) => `/api/v1/organization/${organizationId}/protected`,
    readResponse: saved,
    saveRoute: ({ organizationId }) => `PATCH /api/v1/organization/${organizationId}`,
    fieldLabel: 'Name',
    typedValue: 'Taken name',
    submitButton: 'Save Changes',
  },
  'space profile': {
    page: () => <SpaceProfilePage />,
    urlSearch: inSpace,
    readPath: ({ spaceId }) => `/api/v1/space/${spaceId}/protected`,
    readResponse: saved,
    saveRoute: ({ spaceId }) => `PATCH /api/v1/space/${spaceId}`,
    fieldLabel: 'Name',
    typedValue: 'Taken name',
    submitButton: 'Save Changes',
  },
  'member invitation': {
    page: ({ organizationId }) => <OrganizationUsersPage organizationId={organizationId} />,
    urlSearch: inOrganization,
    readPath: ({ organizationId }) => `/api/v1/organization/${organizationId}/users`,
    saveRoute: ({ organizationId }) => `POST /api/v1/organization/${organizationId}/inquiries`,
    openButton: 'Invite member',
    fieldLabel: 'Email Address',
    typedValue: 'invited@example.com',
    submitButton: 'Send Invitation',
  },
  'new organization': {
    page: () => <OrganizationsPage />,
    urlSearch: () => '',
    readPath: () => '/api/v1/me/organizations',
    saveRoute: () => 'POST /api/v1/organization',
    pendingRow: true,
    openButton: 'Create organization',
    fieldLabel: 'Organization Name',
    typedValue: 'Example',
    submitButton: 'Create',
  },
  'new token': {
    page: () => <TokensPage />,
    urlSearch: () => '',
    readPath: () => '/api/v1/me/tokens',
    saveRoute: () => 'POST /api/v1/me/tokens',
    openButton: 'Create token',
    fieldLabel: 'Token Name',
    typedValue: 'CI deploy',
    submitButton: 'Create Token',
  },
  'new webhook': {
    page: () => <WebhooksPage />,
    urlSearch: () => '',
    readPath: () => '/api/v1/me/webhookSubscriptions',
    saveRoute: () => 'POST /api/v1/me/webhookSubscriptions',
    pendingRow: true,
    openButton: 'Create webhook',
    fieldLabel: 'Endpoint URL',
    typedValue: 'https://example.com/hook',
    submitButton: 'Create webhook',
  },
  'space transfer': {
    page: () => <SpaceTransferInquiryPage />,
    urlSearch: inSpace,
    readPath: ({ spaceId }) => `/api/v1/space/${spaceId}/inquiries/sent`,
    saveRoute: ({ spaceId }) => `POST /api/v1/space/${spaceId}/inquiries`,
    fieldLabel: 'Target organization slug',
    typedValue: 'missing-organization',
    submitButton: 'Request transfer',
  },
  'space update': {
    page: () => <SpaceUpdateInquiryPage />,
    urlSearch: inSpace,
    readPath: ({ spaceId }) => `/api/v1/space/${spaceId}/inquiries/sent`,
    saveRoute: ({ spaceId }) => `POST /api/v1/space/${spaceId}/inquiries`,
    fieldLabel: 'New name',
    typedValue: 'Taken name',
    submitButton: 'Submit request',
  },
};

for (const [name, scenario] of Object.entries(scenarios)) {
  test(`a rejected ${name} keeps the page and what was typed`, async () => {
    const actor = await buildActorInSpace({ organization: 'owner', space: 'owner' });
    const response = Promise.withResolvers<Response>();
    let submitted = 0;
    await withPage(
      scenario.page(actor),
      {
        actor,
        path: `/${scenario.urlSearch(actor)}`,
        routes: {
          [`GET ${scenario.readPath(actor)}`]: () =>
            Response.json(scenario.readResponse ?? emptyList),
          'GET /api/v1/organization/example': () =>
            Response.json({ message: 'Not found' }, { status: 404 }),
          [scenario.saveRoute(actor)]: () => {
            submitted += 1;
            return response.promise;
          },
        },
      },
      async ({ queryClient }) => {
        const { openButton, fieldLabel, typedValue } = scenario;
        if (openButton)
          fireEvent.click((await screen.findAllByRole('button', { name: openButton }))[0]);
        const input = await screen.findByLabelText<HTMLInputElement>(fieldLabel);
        await waitFor(() => expect(input.closest('[inert]')).toBeNull());
        fireEvent.change(screen.getByLabelText(fieldLabel), { target: { value: typedValue } });
        const submitButton = () =>
          screen.getAllByRole('button', { name: scenario.submitButton }).at(-1) as HTMLElement;
        await waitFor(() => expect(submitButton()).toHaveProperty('disabled', false));
        fireEvent.click(submitButton());
        try {
          await waitFor(() => expect(submitted).toBe(1));
          if (scenario.pendingRow) {
            await waitFor(() =>
              expect(screen.getByText(typedValue).closest('tr')?.textContent).toContain('Saving…'),
            );
          }
        } finally {
          await act(async () =>
            response.resolve(Response.json({ message: 'Already taken' }, { status: 409 })),
          );
        }
        await waitFor(() => expect(queryClient.isMutating()).toBe(0));
        expect(screen.getByLabelText<HTMLInputElement>(fieldLabel).value).toBe(typedValue);
        await waitFor(() => expect(submitButton()).toHaveProperty('disabled', false));
      },
    );
  });
}
