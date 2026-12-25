/**
 * @atlas
 * @kind test
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk, primitive:testFactories
 */
import { expect, spyOn, test } from 'bun:test';
import type {
  BillingAccountCreatePortalSessionResponse,
  BillingAccountCreateSetupSessionResponse,
  BillingAccountUpdateData,
  BillingAccountUpdateResponse,
  OrganizationReadManyBillingAccountsResponse,
  OrganizationUserCreateBillingAccountResponse,
} from '@template/sdk';
import { BillingAccountsSection } from '@template/ui/components/billing';
import type { OwnerBillingAccount } from '@template/ui/hooks/useOwnerBillingAccounts';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { buildBillingAccountRecord } from '@template/ui/test/buildBillingAccountRecord';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

const returnUrl = 'https://app.example.com/billing';

const Section = ({ ownedByMyMembership = false }: { ownedByMyMembership?: boolean }) => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  return (
    <BillingAccountsSection
      context={context}
      ownership={{ ownedByMyMembership }}
      returnUrl={returnUrl}
    />
  );
};

const makeListHandler = (rows: OwnerBillingAccount[]) => () =>
  jsonResponse<OrganizationReadManyBillingAccountsResponse>(
    paginatedBody(rows, { pageSize: 1000 }),
  );

const rowOf = async (name: string) => {
  const row = (await screen.findByText(name)).closest('li');
  if (!row) throw new Error(`${name} has no row`);
  return within(row);
};

test('an organization owner changes the default, sharing and deletes an account', async () => {
  const actor = await buildActorInOrganization();
  const { organizationId } = actor;
  const owner = { ownerModel: 'Organization', organizationId } as const;
  const rows = [
    await buildBillingAccountRecord({
      ...owner,
      name: 'Company card',
      billingEmail: 'billing@acme.test',
      status: 'active',
      isDefault: true,
      sharing: 'on',
      isShared: true,
      paymentMethodBrand: 'visa',
      paymentMethodLast4: '4242',
    }),
    await buildBillingAccountRecord({
      ...owner,
      name: 'Backup card',
      status: 'active',
      isDefault: false,
      sharing: 'inherit',
      isShared: false,
    }),
  ];
  const [, backup] = rows;
  const updates: BillingAccountUpdateData['body'][] = [];

  await withPage(
    <Section />,
    {
      actor,
      path: `/billing?org=${organizationId}`,
      routes: {
        [`GET /api/v1/organization/${organizationId}/billingAccounts`]: makeListHandler(rows),
        [`PATCH /api/v1/billingAccount/${backup.id}`]: async (request) => {
          const body = (await request.json()) as BillingAccountUpdateData['body'];
          updates.push(body);
          Object.assign(backup, body);
          return jsonResponse<BillingAccountUpdateResponse>({ data: backup });
        },
        [`DELETE /api/v1/billingAccount/${backup.id}`]: () => {
          rows.pop();
          return new Response(null, { status: 204 });
        },
      },
    },
    async () => {
      const company = await rowOf('Company card');
      company.getByText('Default');
      company.getByText('Shared');
      company.getByText('billing@acme.test · visa •••• 4242');
      expect(company.queryByRole('button', { name: 'Make default' })).toBeNull();

      const backupRow = await rowOf('Backup card');
      fireEvent.change(backupRow.getByLabelText('Sharing for Backup card'), {
        target: { value: 'on' },
      });
      await waitFor(() => expect(updates).toEqual([{ sharing: 'on' }]));

      const makeDefault = backupRow.getByRole('button', { name: 'Make default' });
      await waitFor(() => expect(makeDefault.hasAttribute('disabled')).toBe(false));
      fireEvent.click(makeDefault);
      await waitFor(() => expect(updates).toEqual([{ sharing: 'on' }, { isDefault: true }]));

      const remove = backupRow.getByRole('button', { name: 'Delete Backup card' });
      await waitFor(() => expect(remove.hasAttribute('disabled')).toBe(false));
      fireEvent.click(remove);
      await waitFor(() => expect(screen.queryByText('Backup card')).toBeNull());
    },
  );
});

test.each([
  { status: 'incomplete', button: 'Add payment method', session: 'createSetupSession' },
  { status: 'canceled', button: 'Add payment method', session: 'createSetupSession' },
  { status: 'pastDue', button: 'Manage billing', session: 'createPortalSession' },
] as const)('an account that is $status opens $session', async ({ status, button, session }) => {
  const actor = await buildActorInOrganization();
  const { organizationId } = actor;
  const account = await buildBillingAccountRecord({
    ownerModel: 'Organization',
    organizationId,
    status,
  });
  const url = `https://billing.example.com/${session}`;
  const endpoint = `POST /api/v1/billingAccount/${account.id}`;
  const assign = spyOn(window.location, 'assign').mockImplementation(() => {});
  try {
    await withPage(
      <Section />,
      {
        actor,
        path: `/billing?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/billingAccounts`]: makeListHandler([
            account,
          ]),
          [`${endpoint}/createSetupSession`]: async (request) => {
            expect(await request.json()).toEqual({ successUrl: returnUrl, returnUrl });
            return jsonResponse<BillingAccountCreateSetupSessionResponse>({
              data: { url },
            });
          },
          [`${endpoint}/createPortalSession`]: async (request) => {
            expect(await request.json()).toEqual({ returnUrl });
            return jsonResponse<BillingAccountCreatePortalSessionResponse>({ data: { url } });
          },
        },
      },
      async () => {
        fireEvent.click(await screen.findByRole('button', { name: button }));
        await waitFor(() => expect(assign).toHaveBeenCalledWith(url));
      },
    );
  } finally {
    assign.mockRestore();
  }
});

test('a member reads the shared accounts of an organization without controls', async () => {
  const actor = await buildActorInOrganization('member');
  const { organizationId } = actor;
  const account = await buildBillingAccountRecord({
    ownerModel: 'Organization',
    organizationId,
    name: 'Company card',
    isShared: true,
  });
  await withPage(
    <Section />,
    {
      actor,
      path: `/billing?org=${organizationId}`,
      routes: {
        [`GET /api/v1/organization/${organizationId}/billingAccounts`]: makeListHandler([account]),
      },
    },
    async () => {
      await screen.findByText('Company card');
      expect(screen.queryAllByRole('button')).toHaveLength(0);
      expect(screen.queryByRole('combobox')).toBeNull();
    },
  );
});

test('a member adds an account of their own within the organization', async () => {
  const actor = await buildActorInOrganization('member');
  const { organizationId } = actor;
  const [membership] = actor.me.organizationUsers;
  const rows: OwnerBillingAccount[] = [];
  const endpoint = `/api/v1/organizationUser/${membership.id}/billingAccounts`;
  await withPage(
    <Section ownedByMyMembership />,
    {
      actor,
      path: `/billing?org=${organizationId}`,
      routes: {
        [`GET ${endpoint}`]: makeListHandler(rows),
        [`POST ${endpoint}`]: async (request) => {
          const body = { name: 'My card', billingEmail: 'me@acme.test' };
          expect(await request.json()).toEqual(body);
          rows.push(
            await buildBillingAccountRecord({
              ...body,
              ownerModel: 'OrganizationUser',
              organizationId,
              userId: actor.me.id,
            }),
          );
          return jsonResponse<OrganizationUserCreateBillingAccountResponse>({ data: rows[0] }, 201);
        },
      },
    },
    async () => {
      await screen.findByText('No billing accounts yet.');
      const add = screen.getByRole('button', { name: 'Add account' });
      fireEvent.change(screen.getByLabelText('Account name'), { target: { value: ' My card ' } });
      expect(add.hasAttribute('disabled')).toBe(true);
      fireEvent.change(screen.getByLabelText('Billing email'), {
        target: { value: 'me@acme.test' },
      });
      fireEvent.click(add);
      const row = await rowOf('My card');
      expect(row.queryByRole('combobox')).toBeNull();
    },
  );
});

test('a viewer cannot add an account of their own', async () => {
  const actor = await buildActorInOrganization('viewer');
  const [membership] = actor.me.organizationUsers;
  await withPage(
    <Section ownedByMyMembership />,
    {
      actor,
      path: `/billing?org=${actor.organizationId}`,
      routes: {
        [`GET /api/v1/organizationUser/${membership.id}/billingAccounts`]: makeListHandler([]),
      },
    },
    async () => {
      await screen.findByText('No billing accounts yet.');
      expect(screen.queryByRole('button', { name: 'Add account' })).toBeNull();
    },
  );
});
