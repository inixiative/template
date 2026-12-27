/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk, primitive:testFactories
 */
import { describe, expect, it, mock } from 'bun:test';
import { buildProjectIntegration } from '@template/db/test';
import { flowReadQueryKeyFor } from '@template/ui/lib/flows/flowReadQueryOptions';
import { integrationProviderValues } from '@template/ui/lib/integrationProviders';
import { useAppStore } from '@template/ui/store';
import { answerConfirmation } from '@template/ui/test/answerConfirmation';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { buildProjectRecord } from '@template/ui/test/buildProjectRecord';
import { makeIntegrationsPageScenario } from '@template/ui/test/makeIntegrationsPageScenario';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  waitForElementToBeRemoved,
  within,
} from '@testing-library/react';
import { useState } from 'react';

const ownerSection = (sectionKey: string) =>
  within(screen.getByTestId(`integrations-section-${sectionKey}`));

const providerItems = (container: HTMLElement = document.body) => [
  ...container.querySelectorAll<HTMLElement>('[data-key]'),
];

const providerItem = (provider: string, container: HTMLElement = document.body) => {
  const item = container.querySelector<HTMLElement>(`[data-key="${provider}"]`);
  if (!item) throw new Error(`No ${provider} item`);
  return item;
};

const sectionElement = (sectionKey: string) =>
  screen.getByTestId(`integrations-section-${sectionKey}`);

const providerOrder = (sectionKey: string) =>
  providerItems(sectionElement(sectionKey)).map((item) => item.dataset.key);

const watchNavigation = () => {
  const navigate = mock(async () => {});
  useAppStore.getState().navigation.setNavigate(navigate);
  return navigate;
};

describe('IntegrationsPage', () => {
  it('renders every catalog provider with its own status', async () => {
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner } =
      makeIntegrationsPageScenario(await buildActor());
    integrationsByOwner.User = [
      await buildIntegrationForOwner('Engineering', 'githubOrganization'),
    ];
    await withIntegrationsPage(async () => {
      await screen.findByText('Engineering');

      for (const label of [
        'Slack',
        'Microsoft Teams',
        'Linear',
        'Notion',
        'GitHub user',
        'GitHub organization',
        'Archive',
      ]) {
        expect(screen.getByText(label)).toBeTruthy();
      }
      expect(within(providerItem('githubOrganization')).getByText('Connected')).toBeTruthy();
      expect(await within(providerItem('slack')).findByText('Not connected')).toBeTruthy();
    });
  });

  it("links a family member to its family's settings page, and leaves the rest unlinked", async () => {
    const actor = await buildActorInOrganization();
    const {
      withIntegrationsPage,
      buildIntegrationForOwner,
      integrationsByOwner,
      addIntegrationFamily,
    } = makeIntegrationsPageScenario(actor);

    const google = await addIntegrationFamily('google', 'Organization');
    integrationsByOwner.Organization = [
      await buildIntegrationForOwner('Drive', 'drive', 'Organization', google),
      await buildIntegrationForOwner('Team chat', 'slack', 'Organization'),
    ];
    await withIntegrationsPage(async () => {
      const navigate = watchNavigation();
      await screen.findByText('Drive');

      expect(screen.queryByRole('button', { name: 'Family settings for Team chat' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Family settings for Drive' }));
      expect(navigate).toHaveBeenCalledWith({
        to: `/settings/integrations/families/${google.id}`,
        search: { org: actor.organizationId },
      });
    });
  });

  it('reads every provider section from one list request per owner across tabs', async () => {
    const actor = await buildActorInOrganization('owner');
    const organization = actor.me.organizations[0];
    const membershipId = actor.me.organizationUsers[0].id;
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner, listRequests } =
      makeIntegrationsPageScenario(actor);
    integrationsByOwner.Organization = [
      await buildIntegrationForOwner('Engineering', 'githubOrganization', 'Organization'),
    ];
    await withIntegrationsPage(async ({ queryClient }) => {
      await screen.findByText('Engineering');
      expect(providerItems(sectionElement('tenant')).length).toBe(
        integrationProviderValues.length + 1,
      );
      expect(listRequests()).toEqual([
        {
          method: 'GET',
          path: `/api/v1/organization/${organization.id}/integrations`,
          page: 1,
          pageSize: 1000,
        },
      ]);

      fireEvent.click(screen.getByRole('tab', { name: `Yours in ${organization.name}` }));
      await waitFor(() => expect(listRequests()).toHaveLength(2));
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));

      expect(listRequests()).toEqual([
        {
          method: 'GET',
          path: `/api/v1/organization/${organization.id}/integrations`,
          page: 1,
          pageSize: 1000,
        },
        {
          method: 'GET',
          path: `/api/v1/organizationUser/${membershipId}/integrations`,
          page: 1,
          pageSize: 1000,
        },
      ]);
      expect(providerItems(sectionElement('member')).length).toBe(
        integrationProviderValues.length + 1,
      );
    });
  });

  it('marks providers disabled when the actor cannot manage the owner', async () => {
    const actor = await buildActorInOrganization('viewer');
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner } =
      makeIntegrationsPageScenario(actor);
    integrationsByOwner.Organization = [
      await buildIntegrationForOwner('Engineering', 'githubOrganization', 'Organization'),
    ];
    await withIntegrationsPage(async () => {
      await screen.findByText('Engineering');

      expect(within(providerItem('githubOrganization')).getByText('Connected')).toBeTruthy();
      expect(await within(providerItem('slack')).findByText('Disabled')).toBeTruthy();
      expect(
        (screen.getByRole('button', { name: 'Connect Slack' }) as HTMLButtonElement).disabled,
      ).toBe(true);
      expect(
        (screen.getByRole('button', { name: 'Add custom' }) as HTMLButtonElement).disabled,
      ).toBe(true);
      expect(screen.queryByRole('button', { name: 'Delete Engineering' })).toBeNull();
    });
  });

  it('groups each integration under its provider', async () => {
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner } =
      makeIntegrationsPageScenario(await buildActor());
    integrationsByOwner.User = [
      await buildIntegrationForOwner('Frontend repo', 'githubOrganization'),
      await buildIntegrationForOwner('Backend repo', 'githubOrganization'),
      await buildIntegrationForOwner('Team chat', 'slack'),
      await buildIntegrationForOwner('Legacy', null),
    ];
    await withIntegrationsPage(async () => {
      await screen.findByText('Team chat');
      await screen.findByText('Legacy');

      const github = within(providerItem('githubOrganization'));
      expect(github.getByText('Frontend repo')).toBeTruthy();
      expect(github.getByText('Backend repo')).toBeTruthy();
      expect(github.queryByText('Team chat')).toBeNull();
      expect(within(providerItem('slack')).getByText('Team chat')).toBeTruthy();
      expect(within(providerItem('custom')).getByText('Legacy')).toBeTruthy();
      expect(within(providerItem('linear')).queryByTestId('integration-row')).toBeNull();
    });
  });

  it('collapses large provider groups by default without prefetching collapsed rows and reveals all when expanded', async () => {
    const {
      withIntegrationsPage,
      buildIntegrationForOwner,
      integrationsByOwner,
      batchRequests,
      listRequests,
    } = makeIntegrationsPageScenario(await buildActor());
    const repos = [];
    for (let index = 1; index <= 102; index++) {
      repos.push(
        await buildIntegrationForOwner(
          `Repo ${String(index).padStart(3, '0')}`,
          'githubOrganization',
        ),
      );
    }
    const slack = await buildIntegrationForOwner('Team chat', 'slack');
    integrationsByOwner.User = [...repos, slack];
    await withIntegrationsPage(async () => {
      await screen.findByText('Team chat');
      const github = within(providerItem('githubOrganization'));
      expect(github.queryAllByTestId('integration-row')).toHaveLength(0);

      await waitFor(() => expect(batchRequests).toHaveLength(1));
      expect(batchRequests[0]).toEqual([
        {
          method: 'GET',
          path: `/api/v1/integration/${slack.id}/projectIntegrations?pageSize=1000`,
        },
      ]);

      fireEvent.click(github.getByRole('button', { name: 'Show 102' }));
      await github.findByText('Repo 102', {}, { timeout: 5_000 });

      expect(github.getAllByTestId('integration-row')).toHaveLength(102);
      expect(within(providerItem('slack')).getAllByTestId('integration-row')).toHaveLength(1);
      expect(listRequests()).toHaveLength(1);
    });
  });

  it('keeps remaining rows visible when a hidden collapsible group drops to 2 items', async () => {
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner } =
      makeIntegrationsPageScenario(await buildActor());
    const first = await buildIntegrationForOwner('One', 'slack');
    const second = await buildIntegrationForOwner('Two', 'slack');
    const third = await buildIntegrationForOwner('Three', 'slack');
    integrationsByOwner.User = [first, second, third];
    await withIntegrationsPage(async ({ queryClient }) => {
      fireEvent.click(await screen.findByRole('button', { name: 'Show 3' }));
      const slack = () => within(providerItem('slack'));
      await slack().findByText('One');
      fireEvent.click(slack().getByRole('button', { name: 'Hide' }));
      expect(slack().queryByText('One')).toBeNull();

      integrationsByOwner.User = [first, second];
      await act(async () => {
        await queryClient.invalidateQueries();
      });
      expect(await slack().findByText('One')).toBeTruthy();
      expect(slack().getByText('Two')).toBeTruthy();
      expect(slack().queryByRole('button', { name: /Show|Hide/ })).toBeNull();
    });
  });

  it('batches linked project counts, shows total beyond pageSize, and navigates to project integrations', async () => {
    const actor = await buildActorInSpace({ space: 'owner' });
    const space = {
      ownerModel: 'Space',
      organizationId: actor.organizationId,
      spaceId: actor.spaceId,
    } as const;
    const {
      withIntegrationsPage,
      buildIntegrationForOwner,
      integrationsByOwner,
      projectIntegrationsByPath,
      batchRequests,
    } = makeIntegrationsPageScenario(actor);
    const github = await buildIntegrationForOwner('Acme GitHub', 'githubOrganization', 'Space');
    integrationsByOwner.Space = [
      github,
      await buildIntegrationForOwner('Acme Slack', 'slack', 'Space'),
    ];
    const buildLink = async (name: string) => {
      const project = await buildProjectRecord(name, space);
      const { entity } = await buildProjectIntegration({
        projectId: project.id,
        integrationId: github.id,
      });
      return { ...entity.__serialize(), project, projectIntegrationResources: [] };
    };
    const alpha = await buildLink('Alpha');
    projectIntegrationsByPath[`/api/v1/integration/${github.id}/projectIntegrations`] = {
      total: 120,
      rows: [alpha, await buildLink('Beta')],
    };
    await withIntegrationsPage(async () => {
      const navigate = watchNavigation();
      await screen.findByText('Acme GitHub');

      const countButton = await screen.findByRole('button', { name: '120 projects' });
      expect(batchRequests).toHaveLength(1);
      expect(batchRequests[0]).toHaveLength(2);

      fireEvent.click(countButton);
      expect(await screen.findByText('Showing first 2 of 120')).toBeTruthy();
      fireEvent.click(await screen.findByRole('button', { name: 'Alpha' }));
      expect(navigate).toHaveBeenCalledWith({
        to: `/projects/${alpha.projectId}/integrations`,
        search: { org: actor.organizationId, space: actor.spaceId },
      });
    });
  });

  it('filters available integrations via search and keeps the search box clearable even when <= 4 remain', async () => {
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner } =
      makeIntegrationsPageScenario(await buildActor());
    integrationsByOwner.User = [await buildIntegrationForOwner('Connected Slack', 'slack')];
    await withIntegrationsPage(
      async () => {
        await screen.findByText('Connected Slack');

        const search = screen.getByLabelText('Search integrations');
        fireEvent.change(search, { target: { value: 'slack' } });
        expect(screen.getByText('Already connected above for "slack".')).toBeTruthy();

        fireEvent.change(search, { target: { value: 'linear' } });
        expect(within(providerItem('linear')).getByText('Linear')).toBeTruthy();
        expect(document.querySelector('[data-key="notion"]')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Connect Linear' }));
        fireEvent.change(screen.getByLabelText('Integration name'), { target: { value: 'Eng' } });
        fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
        await waitFor(() => expect(within(providerItem('linear')).getByText('Eng')).toBeTruthy());

        const clearableSearch = screen.getByLabelText('Search integrations');
        fireEvent.change(clearableSearch, { target: { value: '' } });
        expect(within(providerItem('notion')).getByText('Notion')).toBeTruthy();
      },
      {
        providerFitsOwner: (provider) =>
          ['slack', 'linear', 'notion', 'jira', 'drive', 'confluence'].includes(provider),
      },
    );
  });

  it('shows your own integrations only on the personal page, and a tenant page only its member and tenant ones', async () => {
    const actor = await buildActorInSpace({ organization: 'viewer', space: 'owner' });
    const organization = actor.me.organizations[0];
    const space = actor.me.spaces[0];
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner, listRequests } =
      makeIntegrationsPageScenario(actor);
    integrationsByOwner.User = [await buildIntegrationForOwner('My notes', 'notion')];
    integrationsByOwner.Organization = [
      await buildIntegrationForOwner('Company', 'notion', 'Organization'),
    ];
    integrationsByOwner.Space = [await buildIntegrationForOwner('Workspace', 'notion', 'Space')];

    await withIntegrationsPage(
      async () => {
        await screen.findByText('My notes');

        expect(screen.getByRole('button', { name: 'Delete My notes' })).toBeTruthy();
        act(() => {
          useAppStore.getState().tenant.switchToOrganizationContext(organization.id);
        });
        await waitFor(() => expect(ownerSection('tenant').getByText('Company')).toBeTruthy());
        expect(screen.queryByText('My notes')).toBeNull();
        expect(screen.queryByText('Personal')).toBeNull();

        expect(screen.queryByRole('button', { name: 'Delete Company' })).toBeNull();
        act(() => {
          useAppStore.getState().tenant.switchToSpaceContext(space.id);
        });
        await waitFor(() => expect(ownerSection('tenant').getByText('Workspace')).toBeTruthy());
        expect(screen.queryByText('Company')).toBeNull();
        expect(screen.queryByText('My notes')).toBeNull();

        expect([...new Set(listRequests().map((request) => request.path))]).toEqual([
          '/api/v1/me/integrations',
          `/api/v1/organization/${organization.id}/integrations`,
          `/api/v1/space/${space.id}/integrations`,
        ]);
        expect(screen.getByRole('button', { name: 'Delete Workspace' })).toBeTruthy();
      },
      { personal: true },
    );
  });

  describe('a family product', () => {
    it('sends you to set up a family when the owner has none of its key', async () => {
      const actor = await buildActorInOrganization();
      const { withIntegrationsPage } = makeIntegrationsPageScenario(actor);

      await withIntegrationsPage(async () => {
        const navigate = watchNavigation();

        fireEvent.click(screen.getByRole('button', { name: 'Connect Google Drive' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Set up a Google family' }));
        expect(screen.queryByLabelText('Integration name')).toBeNull();
        expect(navigate).toHaveBeenCalledWith({
          to: '/settings/integrations/families',
          search: { org: actor.organizationId },
        });
      });
    });

    it('submits Jira without selecting a family', async () => {
      const { withIntegrationsPage, requests } = makeIntegrationsPageScenario(await buildActor());
      await withIntegrationsPage(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Connect Jira' }));
        fireEvent.change(await screen.findByLabelText('Integration name'), {
          target: { value: 'Tickets' },
        });
        expect(screen.queryByRole('button', { name: /Set up a/ })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
        await waitFor(() =>
          expect(requests.find((request) => request.method === 'POST')).toEqual({
            method: 'POST',
            path: '/api/v1/me/integrations',
            body: { name: 'Tickets', provider: 'jira' },
          }),
        );
      });
    });

    it("joins the owner's only family of its key without asking", async () => {
      const { withIntegrationsPage, requests, addIntegrationFamily } = makeIntegrationsPageScenario(
        await buildActor(),
      );
      const google = await addIntegrationFamily('google');
      await addIntegrationFamily('github');

      await withIntegrationsPage(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Connect Google Drive' }));
        await waitFor(() => expect(screen.getByLabelText('Integration name')).toBeTruthy());
        expect(screen.queryByLabelText('Family')).toBeNull();
        fireEvent.change(screen.getByLabelText('Integration name'), {
          target: { value: 'Docs' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
        await waitFor(() =>
          expect(requests.find((request) => request.method === 'POST')).toMatchObject({
            body: { name: 'Docs', provider: 'drive', integrationFamilyId: google.id },
          }),
        );
      });
    });

    it('connects with the organization family when the actor also has a personal one', async () => {
      const actor = await buildActorInOrganization();
      const { withIntegrationsPage, requests, addIntegrationFamily } =
        makeIntegrationsPageScenario(actor);
      await addIntegrationFamily('google');
      const team = await addIntegrationFamily('google', 'Organization');
      await withIntegrationsPage(async () => {
        fireEvent.click(
          ownerSection('tenant').getByRole('button', { name: 'Connect Google Drive' }),
        );
        fireEvent.change(await screen.findByLabelText('Integration name'), {
          target: { value: 'Team drive' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
        await waitFor(() =>
          expect(requests.find((request) => request.method === 'POST')).toMatchObject({
            path: `/api/v1/organization/${actor.organizationId}/integrations`,
            body: { integrationFamilyId: team.id },
          }),
        );
      });
    });

    it('asks which family when the owner has several of its key', async () => {
      const { withIntegrationsPage, requests, addIntegrationFamily } = makeIntegrationsPageScenario(
        await buildActor(),
      );
      await addIntegrationFamily('github');
      const second = await addIntegrationFamily('github');

      await withIntegrationsPage(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Connect GitHub organization' }));
        fireEvent.change(await screen.findByLabelText('Integration name'), {
          target: { value: 'Acme' },
        });
        expect(screen.getByRole('button', { name: 'Connect' }).hasAttribute('disabled')).toBe(true);
        expect(screen.getByRole('option', { name: `${second.name} (GitHub)` })).toBeTruthy();
        fireEvent.change(screen.getByLabelText('Family'), { target: { value: second.id } });
        fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
        await waitFor(() =>
          expect(requests.find((request) => request.method === 'POST')).toMatchObject({
            body: {
              name: 'Acme',
              provider: 'githubOrganization',
              integrationFamilyId: second.id,
            },
          }),
        );
      });
    });
  });

  it("connect opens the provider's create flow and lists the new integration under it", async () => {
    const { withIntegrationsPage, requests } = makeIntegrationsPageScenario(await buildActor());
    await withIntegrationsPage(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Connect Slack' }));
      await screen.findByText('Connect Slack');
      fireEvent.change(screen.getByLabelText('Integration name'), {
        target: { value: 'Support workspace' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Connect' }));

      await waitFor(() =>
        expect(within(providerItem('slack')).getByText('Support workspace')).toBeTruthy(),
      );
      expect(requests.find((request) => request.method === 'POST')).toEqual({
        method: 'POST',
        path: '/api/v1/me/integrations',
        body: { name: 'Support workspace', provider: 'slack' },
      });
      await waitFor(() =>
        expect(within(providerItem('slack')).getByText('Connected')).toBeTruthy(),
      );
    });
  });

  it('a rejected connect keeps the form open with the typed name', async () => {
    const { withIntegrationsPage, requests } = makeIntegrationsPageScenario(await buildActor());
    await withIntegrationsPage(
      async ({ queryClient }) => {
        fireEvent.click(screen.getByRole('button', { name: 'Connect Slack' }));
        fireEvent.change(await screen.findByLabelText('Integration name'), {
          target: { value: 'Taken name' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
        await waitFor(() =>
          expect(requests.some((request) => request.method === 'POST')).toBe(true),
        );
        await waitFor(() => expect(queryClient.isMutating()).toBe(0));
        expect(screen.getByLabelText<HTMLInputElement>('Integration name').value).toBe(
          'Taken name',
        );
        expect(within(providerItem('slack')).queryByTestId('integration-row')).toBeNull();
      },
      { rejectCreate: true },
    );
  });

  it('always shows the Custom card, and Add custom creates an integration without a provider', async () => {
    const { withIntegrationsPage, requests } = makeIntegrationsPageScenario(await buildActor());
    await withIntegrationsPage(async () => {
      const custom = within(providerItem('custom'));
      expect(custom.getByText('Custom')).toBeTruthy();
      expect(custom.queryByTestId('integration-row')).toBeNull();

      fireEvent.click(custom.getByRole('button', { name: 'Add custom' }));
      await screen.findByText('Add custom integration');
      fireEvent.change(screen.getByLabelText('Integration name'), {
        target: { value: 'Internal webhook' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));

      await waitFor(() =>
        expect(within(providerItem('custom')).getByText('Internal webhook')).toBeTruthy(),
      );
      expect(requests.find((request) => request.method === 'POST')).toEqual({
        method: 'POST',
        path: '/api/v1/me/integrations',
        body: { name: 'Internal webhook', provider: null },
      });
    });
  });

  it("a provider's own connect flow replaces the generic one and refreshes the list", async () => {
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner } =
      makeIntegrationsPageScenario(await buildActor());
    await withIntegrationsPage(
      async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Connect GitHub organization' }));
        expect(screen.queryByLabelText('Integration name')).toBeNull();
        integrationsByOwner.User = [
          await buildIntegrationForOwner('Platform', 'githubOrganization'),
        ];
        fireEvent.click(screen.getByRole('button', { name: 'Finish GitHub' }));

        await waitFor(() =>
          expect(within(providerItem('githubOrganization')).getByText('Platform')).toBeTruthy(),
        );
        expect(screen.queryByRole('button', { name: 'Finish GitHub' })).toBeNull();
      },
      {
        connectFlows: {
          githubOrganization: ({ onConnected }) => (
            <button type="button" onClick={onConnected}>
              Finish GitHub
            </button>
          ),
        },
      },
    );
  });

  it('connects through the organization when the context is an organization', async () => {
    const actor = await buildActorInOrganization('owner');
    const organization = actor.me.organizations[0];
    const { withIntegrationsPage, requests } = makeIntegrationsPageScenario(actor);
    await withIntegrationsPage(async () => {
      fireEvent.click(ownerSection('tenant').getByRole('button', { name: 'Connect Linear' }));
      fireEvent.change(screen.getByLabelText('Integration name'), {
        target: { value: 'Product' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Connect' }));

      await waitFor(() =>
        expect(
          within(providerItem('linear', sectionElement('tenant'))).getByText('Product'),
        ).toBeTruthy(),
      );
      expect(requests.find((request) => request.method === 'POST')?.path).toBe(
        `/api/v1/organization/${organization.id}/integrations`,
      );
    });
  });

  it('deletes an integration from under its provider', async () => {
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner, requests } =
      makeIntegrationsPageScenario(await buildActor());
    integrationsByOwner.User = [await buildIntegrationForOwner('Old chat', 'slack')];
    await withIntegrationsPage(async () => {
      await screen.findByText('Old chat');

      fireEvent.click(screen.getByRole('button', { name: 'Delete Old chat' }));
      await answerConfirmation('Delete integration');

      await waitForElementToBeRemoved(() => screen.queryByText('Old chat'));
      await waitFor(() =>
        expect(within(providerItem('slack')).getByText('Not connected')).toBeTruthy(),
      );
      const deleted = requests.filter((request) => request.method === 'DELETE');
      expect(deleted).toHaveLength(1);
      expect(deleted[0]?.path).toMatch(/^\/api\/v1\/integration\//);
    });
  });

  it('opens a connect section from its link', async () => {
    const { withIntegrationsPage, requests } = makeIntegrationsPageScenario(await buildActor());
    await withIntegrationsPage(
      async () => {
        fireEvent.change(await screen.findByLabelText('Integration name'), {
          target: { value: 'Linked' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Connect' }));

        await waitFor(() =>
          expect(requests.find((request) => request.method === 'POST')).toEqual({
            method: 'POST',
            path: '/api/v1/me/integrations',
            body: { name: 'Linked', provider: 'slack' },
          }),
        );
      },
      { hash: '#connect-slack' },
    );
  });

  it('offers only the providers that fit the owner each section is for', async () => {
    const actor = await buildActorInOrganization('owner');
    const organization = actor.me.organizations[0];
    const { withIntegrationsPage } = makeIntegrationsPageScenario(actor);
    await withIntegrationsPage(
      async () => {
        await waitFor(() => expect(providerItem('slack', sectionElement('tenant'))).toBeTruthy());
        fireEvent.click(screen.getByRole('tab', { name: `Yours in ${organization.name}` }));
        expect(providerOrder('member')).not.toContain('slack');
        expect(providerOrder('member')).toContain('linear');
      },
      {
        providerFitsOwner: (provider, ownerModel) =>
          provider !== 'slack' || ownerModel === 'Organization',
      },
    );
  });

  it('rechecks the active flow once a connect flow finishes', async () => {
    const { withIntegrationsPage } = makeIntegrationsPageScenario(await buildActor());

    await withIntegrationsPage(
      async ({ queryClient }) => {
        act(() => {
          useAppStore.getState().navigation.setFlowId('flow-1');
        });
        const key = flowReadQueryKeyFor('flow-1');
        queryClient.setQueryData(key, { currentStep: 0, steps: [{ id: 'connect' }] });

        fireEvent.click(screen.getByRole('button', { name: 'Connect GitHub organization' }));
        fireEvent.click(screen.getByRole('button', { name: 'Finish GitHub' }));

        await waitFor(() => expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true));
      },
      {
        connectFlows: {
          githubOrganization: ({ onConnected }) => (
            <button type="button" onClick={onConnected}>
              Finish GitHub
            </button>
          ),
        },
      },
    );
  });

  it('keeps your membership integrations manageable on a tenant page you cannot manage', async () => {
    const actor = await buildActorInOrganization('viewer');
    const organization = actor.me.organizations[0];
    const { withIntegrationsPage } = makeIntegrationsPageScenario(actor);
    await withIntegrationsPage(async () => {
      expect(
        ownerSection('tenant')
          .getByRole('button', { name: 'Connect Slack' })
          .hasAttribute('disabled'),
      ).toBe(true);

      fireEvent.click(screen.getByRole('tab', { name: `Yours in ${organization.name}` }));
      await waitFor(() =>
        expect(
          ownerSection('member')
            .getByRole('button', { name: 'Connect Slack' })
            .hasAttribute('disabled'),
        ).toBe(false),
      );
    });
  });

  it('lists connected providers first, then the rest, then Custom, each once', async () => {
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner } =
      makeIntegrationsPageScenario(await buildActor());
    integrationsByOwner.User = [await buildIntegrationForOwner('Team chat', 'slack')];
    await withIntegrationsPage(async () => {
      await screen.findByText('Team chat');

      const order = providerOrder('user');
      expect(order[0]).toBe('slack');
      expect(order.at(-1)).toBe('custom');
      expect(new Set(order).size).toBe(order.length);
      const slack = within(providerItem('slack'));
      expect(slack.getByText('Connected')).toBeTruthy();
      expect(slack.getByText('Team chat')).toBeTruthy();
    });
  });

  it('connects through your membership from its own link, and through the tenant from the plain one', async () => {
    const actor = await buildActorInOrganization('owner');
    const organization = actor.me.organizations[0];
    const membershipId = actor.me.organizationUsers[0].id;
    const { withIntegrationsPage, requests } = makeIntegrationsPageScenario(actor);
    const seenOwnerModels = new Set<string>();
    await withIntegrationsPage(
      async () => {
        await waitFor(() =>
          expect(
            screen.getByRole('tab', { name: `Yours in ${organization.name}`, selected: true }),
          ).toBeTruthy(),
        );
        fireEvent.change(await screen.findByLabelText('Integration name'), {
          target: { value: 'Mine here' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
        await waitFor(() =>
          expect(requests.find((request) => request.method === 'POST')?.path).toBe(
            `/api/v1/organizationUser/${membershipId}/integrations`,
          ),
        );
        expect([...seenOwnerModels].sort()).toEqual(['OrganizationUser']);
      },
      {
        hash: '#member-connect-linear',
        providerFitsOwner: (_provider, ownerModel) => {
          seenOwnerModels.add(ownerModel);
          return true;
        },
      },
    );

    requests.length = 0;
    await withIntegrationsPage(
      async () => {
        fireEvent.change(await screen.findByLabelText('Integration name'), {
          target: { value: 'Team' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
        await waitFor(() =>
          expect(requests.find((request) => request.method === 'POST')?.path).toBe(
            `/api/v1/organization/${organization.id}/integrations`,
          ),
        );
      },
      { hash: '#connect-linear' },
    );
  });

  it('switches between space and space-membership tabs on a space page', async () => {
    const actor = await buildActorInSpace({ organization: 'owner', space: 'owner' });
    const space = actor.me.spaces[0];
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner } =
      makeIntegrationsPageScenario(actor);
    integrationsByOwner.Space = [
      await buildIntegrationForOwner('Space repo', 'githubOrganization', 'Space'),
    ];
    integrationsByOwner.SpaceUser = [
      await buildIntegrationForOwner('My space repo', 'githubOrganization', 'SpaceUser'),
    ];

    await withIntegrationsPage(async () => {
      await screen.findByText('Space repo');
      expect(screen.queryByText('My space repo')).toBeNull();

      fireEvent.click(screen.getByRole('tab', { name: `Yours in ${space.name}` }));
      await screen.findByText('My space repo');
      expect(screen.queryByText('Space repo')).toBeNull();
    });
  });

  it('mounts stateful connect flows as React components without violating hook order', async () => {
    const { withIntegrationsPage } = makeIntegrationsPageScenario(await buildActor());
    const StatefulConnectFlow = ({ onClose }: { onClose: () => void }) => {
      const [clicks, setClicks] = useState(0);
      return (
        <div>
          <button type="button" onClick={() => setClicks((count) => count + 1)}>
            Stateful flow ({clicks})
          </button>
          <button type="button" onClick={onClose}>
            Close stateful flow
          </button>
        </div>
      );
    };
    await withIntegrationsPage(
      async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Connect GitHub organization' }));
        const action = await screen.findByRole('button', { name: 'Stateful flow (0)' });
        fireEvent.click(action);
        expect(screen.getByRole('button', { name: 'Stateful flow (1)' })).toBeTruthy();
      },
      { connectFlows: { githubOrganization: StatefulConnectFlow } },
    );
  });

  it('keeps an open connect flow and its state when the list gains that provider', async () => {
    const { withIntegrationsPage, buildIntegrationForOwner, integrationsByOwner } =
      makeIntegrationsPageScenario(await buildActor());
    const StatefulConnectFlow = () => {
      const [clicks, setClicks] = useState(0);
      return (
        <button type="button" onClick={() => setClicks((count) => count + 1)}>
          Stateful flow ({clicks})
        </button>
      );
    };
    await withIntegrationsPage(
      async ({ queryClient }) => {
        fireEvent.click(screen.getByRole('button', { name: 'Connect GitHub organization' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Stateful flow (0)' }));

        integrationsByOwner.User = [
          await buildIntegrationForOwner('Mid sign-in', 'githubOrganization'),
        ];
        await queryClient.invalidateQueries();
        await screen.findByText('Mid sign-in');
        expect(screen.getByRole('button', { name: 'Stateful flow (1)' })).toBeTruthy();
      },
      { connectFlows: { githubOrganization: StatefulConnectFlow } },
    );
  });
});
