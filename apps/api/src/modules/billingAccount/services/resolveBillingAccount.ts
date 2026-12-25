/**
 * @atlas
 * @kind service
 * @partOf feature:billing
 * @uses infrastructure:prisma
 */
import { db, polymorphicArmKeys, polymorphicKeyColumns } from '@template/db';
import type { BillingAccount, BillingResource } from '@template/db/generated/client/client';
import {
  BillingAccountOwnerModel,
  BillingResourceResourceModel,
} from '@template/db/generated/client/enums';
import { pick } from 'es-toolkit';
import type { BillableModel } from '#/modules/billingAccount/lib/billableModels';
import {
  type BillingOwner,
  billingOwnerWhere,
} from '#/modules/billingAccount/lib/billingOwnerWhere';
import { isBillingOwnerAllowed } from '#/modules/billingAccount/services/isBillingOwnerAllowed';

/** A billable model's row; a project integration's carries its project, whose owner pays for it. */
export type BillableRecord = Record<string, unknown> & { id: string; project?: BillingOwner };

export type ResolvedBillingAccount = {
  billingAccount: BillingAccount;
  billingResource: BillingResource | null;
  resolvedFromModel: BillableModel;
};

type ResourceKeys = Omit<
  Pick<BillingResource, Extract<keyof BillingResource, `resource${string}`>>,
  'resourceModel'
>;

/** The models tried for a record's own project steps, then for its owner, nearest first. */
const PROJECT_STEPS: Partial<Record<BillableModel, readonly BillableModel[]>> = {
  Project: ['Project'],
  ProjectIntegration: ['ProjectIntegration', 'Project'],
};
const OWNER_STEPS: Record<BillingAccountOwnerModel, readonly BillableModel[]> = {
  User: ['User'],
  Organization: ['Organization'],
  Space: ['Space', 'Organization'],
  OrganizationUser: ['OrganizationUser', 'Organization'],
  SpaceUser: ['SpaceUser', 'OrganizationUser', 'Space', 'Organization'],
};

const billingOwnerOf = (model: BillableModel, record: BillableRecord): BillingOwner => {
  if (model === 'ProjectIntegration') return record.project as BillingOwner;
  if (model === 'Project') return record as unknown as BillingOwner;
  return {
    userId: null,
    organizationId: null,
    spaceId: null,
    ownerModel: model,
    ...polymorphicArmKeys('BillingAccount', 'ownerModel', model, record),
  };
};

const isOwnerModel = (model: BillableModel): model is BillingAccountOwnerModel =>
  model in BillingAccountOwnerModel;

const isResourceModel = (model: BillableModel): model is BillingResourceResourceModel =>
  model in BillingResourceResourceModel;

const fetchAssigned = async (
  resourceModel: BillingResourceResourceModel,
  resourceKeys: ResourceKeys,
): Promise<ResolvedBillingAccount | null> => {
  const columns = polymorphicKeyColumns('BillingResource', 'resourceModel', resourceModel);
  const assigned = await db.billingResource.findFirst({
    where: { resourceModel, ...pick(resourceKeys, columns as (keyof ResourceKeys)[]) },
    include: { billingAccount: true },
  });
  if (!assigned) return null;
  const { billingAccount, ...billingResource } = assigned;
  if (!(await isBillingOwnerAllowed(billingAccount))) return null;
  return { billingAccount, billingResource, resolvedFromModel: resourceModel };
};

const fetchOwnerDefault = async (owner: BillingOwner): Promise<ResolvedBillingAccount | null> => {
  if (!(await isBillingOwnerAllowed(owner))) return null;
  const billingAccount = await db.billingAccount.findFirst({
    where: { ...billingOwnerWhere(owner), isDefault: true },
  });
  if (!billingAccount) return null;
  return { billingAccount, billingResource: null, resolvedFromModel: owner.ownerModel };
};

/** The account that pays for a record. At each step an assigned account wins over an owner's default. */
export const resolveBillingAccount = async (
  model: BillableModel,
  record: BillableRecord,
): Promise<ResolvedBillingAccount | null> => {
  const owner = billingOwnerOf(model, record);
  const resourceKeys = {
    resourceUserId: owner.userId,
    resourceOrganizationId: owner.organizationId,
    resourceSpaceId: owner.spaceId,
    resourceProjectId: model === 'Project' ? record.id : ((record.projectId as string) ?? null),
    resourceProjectIntegrationId: record.id,
  };

  for (const step of [...(PROJECT_STEPS[model] ?? []), ...OWNER_STEPS[owner.ownerModel]]) {
    const resolved =
      (isResourceModel(step) && (await fetchAssigned(step, resourceKeys))) ||
      (isOwnerModel(step) && (await fetchOwnerDefault({ ...owner, ownerModel: step })));
    if (resolved) return resolved;
  }
  return null;
};
