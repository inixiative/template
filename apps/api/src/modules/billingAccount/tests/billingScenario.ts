import type {
  Organization,
  OrganizationUser,
  Space,
  SpaceUser,
  User,
} from '@template/db/generated/client/client';
import {
  BillingAccountOwnerModel,
  BillingAccountStatus,
  BillingProvider,
  Role,
  SettingResourceModel,
} from '@template/db/generated/client/enums';
import {
  createOrganization,
  createOrganizationUser,
  createSetting,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { type BillingAccountState, type BillingClient, billingRegistry } from '#/lib/billing';
import { billingAccountRouter } from '#/modules/billingAccount';
import { billingResourceRouter } from '#/modules/billingResource';
import { inquiryRouter } from '#/modules/inquiry';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { organizationUserRouter } from '#/modules/organizationUser';
import { spaceRouter } from '#/modules/space';
import { spaceUserRouter } from '#/modules/spaceUser';
import { billingWebhooksRouter } from '#/routes/billingWebhooks';
import { createTestApp } from '#tests/createTestApp';

export type BillingMember = {
  user: User;
  organizationUser: OrganizationUser;
  spaceUser: SpaceUser;
};

export type BillingScenario = {
  organization: Organization;
  space: Space;
  owner: BillingMember;
  member: BillingMember;
};

const createMember = async (
  organization: Organization,
  space: Space,
  role: Role,
): Promise<BillingMember> => {
  const { entity: user } = await createUser();
  const membership = { organizationId: organization.id, userId: user.id, role };
  const { entity: organizationUser } = await createOrganizationUser(membership);
  const { entity: spaceUser } = await createSpaceUser({ ...membership, spaceId: space.id });
  return { user, organizationUser, spaceUser };
};

export const createBillingScenario = async (): Promise<BillingScenario> => {
  const { entity: organization } = await createOrganization();
  const { entity: space } = await createSpace({ organizationId: organization.id });
  return {
    organization,
    space,
    owner: await createMember(organization, space, Role.owner),
    member: await createMember(organization, space, Role.member),
  };
};

export const billingAppFor = (
  { user, organizationUser, spaceUser }: BillingMember,
  otherOrganizationUsers: OrganizationUser[] = [],
) =>
  createTestApp({
    mockUser: user,
    mockOrganizationUsers: [organizationUser, ...otherOrganizationUsers],
    mockSpaceUsers: [spaceUser],
    mount: [
      (app) => app.route('/api/v1/me', meRouter),
      (app) => app.route('/api/v1/organization', organizationRouter),
      (app) => app.route('/api/v1/space', spaceRouter),
      (app) => app.route('/api/v1/organizationUser', organizationUserRouter),
      (app) => app.route('/api/v1/spaceUser', spaceUserRouter),
      (app) => app.route('/api/v1/billingAccount', billingAccountRouter),
      (app) => app.route('/api/v1/billingResource', billingResourceRouter),
      (app) => app.route('/api/v1/inquiry', inquiryRouter),
      (app) => app.route('/api/webhooks/billing', billingWebhooksRouter),
    ],
  }).app;

export const organizationOwned = ({ organization }: BillingScenario) => ({
  ownerModel: BillingAccountOwnerModel.Organization,
  organizationId: organization.id,
});

export const spaceOwned = ({ organization, space }: BillingScenario) => ({
  ownerModel: BillingAccountOwnerModel.Space,
  organizationId: organization.id,
  spaceId: space.id,
});

const createBooleanSetting = async (
  resource: Omit<Parameters<typeof createSetting>[0], 'key'>,
  key: string,
  valueBoolean: boolean,
) => (await createSetting({ ...resource, key, valueBoolean, valueText: null })).entity;

export const createOrganizationBillingSetting = (
  organization: Organization,
  key: string,
  value = true,
) =>
  createBooleanSetting(
    {
      resourceModel: SettingResourceModel.Organization,
      resourceId: organization.id,
      resourceOrganizationId: organization.id,
    },
    key,
    value,
  );

export const createSpaceBillingSetting = (space: Space, key: string, value = true) =>
  createBooleanSetting(
    {
      resourceModel: SettingResourceModel.Space,
      resourceId: space.id,
      resourceOrganizationId: space.organizationId,
      resourceSpaceId: space.id,
    },
    key,
    value,
  );

export const createMemberBillingSetting = (
  { id, organizationId, userId }: OrganizationUser,
  key: string,
  value = true,
) =>
  createBooleanSetting(
    {
      resourceModel: SettingResourceModel.OrganizationUser,
      resourceId: id,
      resourceOrganizationId: organizationId,
      resourceUserId: userId,
    },
    key,
    value,
  );

export const activeState = (state: Partial<BillingAccountState> = {}): BillingAccountState => ({
  externalCustomerId: 'customer_1',
  externalSubscriptionId: 'subscription_1',
  status: BillingAccountStatus.active,
  currentPeriodStart: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  paymentMethod: { type: 'card', brand: 'visa', last4: '4242', expMonth: 12, expYear: 2029 },
  otherActiveSubscriptionIds: [],
  ...state,
});

/** Stands in for the provider: `calls` records what billing asked of it, `restore` puts the real client back. */
export const installFakeBillingClient = (overrides: Partial<BillingClient> = {}) => {
  const original = billingRegistry.get(BillingProvider.polar);
  const calls: { method: string; input: unknown }[] = [];
  const recorded =
    <Input, Result>(method: string, answer: (input: Input) => Result) =>
    async (input: Input): Promise<Result> => {
      calls.push({ method, input });
      return answer(input);
    };

  billingRegistry.register(BillingProvider.polar, {
    provider: BillingProvider.polar,
    ensureCustomer: recorded('ensureCustomer', () => ({ externalCustomerId: 'customer_1' })),
    updateCustomer: recorded('updateCustomer', () => undefined),
    createSetupSession: recorded('createSetupSession', () => ({
      url: 'https://billing.example.com/setup',
      externalSessionId: 'session_1',
      expiresAt: null,
    })),
    createPortalSession: recorded('createPortalSession', () => ({
      url: 'https://billing.example.com/portal',
    })),
    cancelBillingAccount: recorded('cancelBillingAccount', () => undefined),
    fetchBillingAccountState: recorded('fetchBillingAccountState', () => activeState()),
    ingestUsageEvents: async (events) => ({ accepted: events.length, rejected: [] }),
    parseWebhook: original.parseWebhook,
    ...overrides,
  });

  return {
    calls,
    callsTo: (method: string) => calls.filter((call) => call.method === method),
    restore: () => billingRegistry.register(BillingProvider.polar, original),
  };
};
