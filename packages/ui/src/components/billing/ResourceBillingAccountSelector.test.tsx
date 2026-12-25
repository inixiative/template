/**
 * @atlas
 * @kind test
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk, primitive:testFactories
 */
import { expect, test } from 'bun:test';
import type {
  BillingAccountResolveResponse,
  BillingResourceCreateData,
  BillingResourceCreateResponse,
} from '@template/sdk';
import { ResourceBillingAccountSelector } from '@template/ui/components/billing';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { buildBillingAccountRecord } from '@template/ui/test/buildBillingAccountRecord';
import { buildProjectRecord } from '@template/ui/test/buildProjectRecord';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';

type Resolved = BillingAccountResolveResponse['data'];

const billingResourceId = '01950000-0000-7000-8000-000000000099';
const unpaid: Resolved = {
  status: null,
  source: null,
  resolvedFromModel: null,
  billingResourceId: null,
  billingAccount: null,
};

const buildScenario = async (role: 'owner' | 'viewer') => {
  const actor = await buildActorInOrganization(role);
  const owner = { ownerModel: 'Organization', organizationId: actor.organizationId } as const;
  return {
    actor,
    path: `/billing?org=${actor.organizationId}`,
    project: await buildProjectRecord('Apollo', owner),
    account: await buildBillingAccountRecord({ ...owner, name: 'Company card', status: 'active' }),
  };
};

test('a project owner assigns an account, then removes it', async () => {
  const { actor, path, project, account } = await buildScenario('owner');
  let resolved = unpaid;
  await withPage(
    <ResourceBillingAccountSelector
      resource={{ resourceModel: 'Project', record: project }}
      availableAccounts={[account]}
    />,
    {
      actor,
      path,
      routes: {
        'GET /api/v1/billingAccount/resolve': (_, url) => {
          expect(Object.fromEntries(url.searchParams)).toEqual({
            resourceModel: 'Project',
            resourceId: project.id,
          });
          return jsonResponse<BillingAccountResolveResponse>({ data: resolved });
        },
        'POST /api/v1/billingResource': async (request) => {
          const body = (await request.json()) as BillingResourceCreateData['body'];
          expect(body).toEqual({
            resourceModel: 'Project',
            resourceProjectId: project.id,
            billingAccountId: account.id,
          });
          resolved = {
            status: 'active',
            source: 'billingResource',
            resolvedFromModel: 'Project',
            billingResourceId,
            billingAccount: account,
          };
          return jsonResponse<BillingResourceCreateResponse>(
            {
              data: {
                id: billingResourceId,
                createdAt: account.createdAt,
                updatedAt: account.updatedAt,
                deletedAt: null,
                billingAccountId: account.id,
                resourceModel: 'Project',
                resourceOrganizationId: null,
                resourceSpaceId: null,
                resourceUserId: null,
                resourceProjectId: project.id,
                resourceProjectIntegrationId: null,
              },
            },
            201,
          );
        },
        [`DELETE /api/v1/billingResource/${billingResourceId}`]: () => {
          resolved = unpaid;
          return new Response(null, { status: 204 });
        },
      },
    },
    async () => {
      await screen.findByText('No billing account pays for this yet.');
      const assign = screen.getByRole('button', { name: 'Assign account' });
      expect(assign.hasAttribute('disabled')).toBe(true);
      fireEvent.change(screen.getByLabelText('Select billing account'), {
        target: { value: account.id },
      });
      fireEvent.click(assign);

      await screen.findByText('Paid by the account assigned to the project.');
      screen.getByText('Company card');
      const remove = await screen.findByRole('button', { name: 'Remove' });
      await waitFor(() => expect(remove.hasAttribute('disabled')).toBe(false));
      fireEvent.click(remove);
      await screen.findByText('No billing account pays for this yet.');
    },
  );
});

test('a viewer sees only that a private account pays', async () => {
  const { actor, path, project, account } = await buildScenario('viewer');
  await withPage(
    <ResourceBillingAccountSelector
      resource={{ resourceModel: 'Project', record: project }}
      availableAccounts={[account]}
    />,
    {
      actor,
      path,
      routes: {
        'GET /api/v1/billingAccount/resolve': () =>
          jsonResponse<BillingAccountResolveResponse>({
            data: {
              ...unpaid,
              status: 'pastDue',
              source: 'ownerDefault',
              resolvedFromModel: 'Organization',
            },
          }),
      },
    },
    async () => {
      await screen.findByText('Private billing account');
      screen.getByText('Paid by the default account of the organization.');
      screen.getByText('past due');
      expect(screen.queryAllByRole('button')).toHaveLength(0);
    },
  );
});
