/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import {
  type EmailComponentDeleteImpactResponse,
  type EmailComponentReadResponse,
  type EmailComponentUpdateData,
  type MeCreateEmailComponentData,
  type MeReadManyEmailComponentsResponse,
  sdk,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQueryOptions, type QuerySlot } from '@template/ui/lib/apiQueryOptions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { TenantContext } from '@template/ui/store/types/tenant';

export type EmailComponentRecord = EmailComponentReadResponse['data'];
export type EmailComponentCreateBody = MeCreateEmailComponentData['body'];
export type EmailComponentUpdateBody = EmailComponentUpdateData['body'];

export type EmailComponentQueries = {
  list: QuerySlot<MeReadManyEmailComponentsResponse>;
  create: (body: EmailComponentCreateBody) => Promise<EmailComponentRecord>;
  update: (id: string, body: EmailComponentUpdateBody) => Promise<EmailComponentRecord>;
  delete: (id: string) => Promise<void>;
  deleteImpact: (id: string) => Promise<EmailComponentDeleteImpactResponse>;
};

const sharedMutations = {
  update: async (id: string, body: EmailComponentUpdateBody) =>
    (await apiMutation(sdk.emailComponent.update)({ path: { id }, body })).data,
  delete: async (id: string) => {
    await apiMutation(sdk.emailComponent.delete)({ path: { id } });
  },
  deleteImpact: async (id: string) =>
    (await apiMutation(sdk.emailComponent.deleteImpact)({ path: { id } })).data,
};

export const emailComponentQueries = (
  context: TenantContext,
  options?: { ownerModel?: OwnerModel },
): EmailComponentQueries => {
  const { module, path } = ownerOperationTarget(context, options?.ownerModel);
  const boundPath = path ? { path } : undefined;
  const createComponent = apiMutation(sdk[module].emailComponent.create, boundPath);
  return {
    list: apiQueryOptions(sdk[module].emailComponent.readMany, boundPath),
    create: async (body) => (await createComponent({ body })).data,
    ...sharedMutations,
  };
};
