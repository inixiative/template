/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import type { HydratedRecord, IntegrationFamilyKey } from '@template/db';
import { type MeReadManySettingsData, sdk } from '@template/sdk';
import type { SettingResourceModelName, SettingUpsertDraftItem } from '@template/shared/settings';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import type { IntegrationProvider } from '@template/ui/lib/integrationProviders';
import { type OwnerModule, ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { TenantContext } from '@template/ui/store/types/tenant';
import { lowerFirst } from 'es-toolkit';

export type SettingListQueryParams = NonNullable<MeReadManySettingsData['query']>;
export type SettingUpdateManyVariables = { body: SettingUpsertDraftItem[] };

export type SettingExplicitTarget = {
  model: 'Project' | 'Integration' | 'ProjectIntegration' | 'IntegrationFamily';
  id: string;
  record?: HydratedRecord;
  integrationProvider?: IntegrationProvider;
  integrationFamilyKey?: IntegrationFamilyKey;
};

type ExplicitSettingModule = 'project' | 'integration' | 'projectIntegration' | 'integrationFamily';
type SettingModule = OwnerModule | ExplicitSettingModule;

const deleteSetting = {
  mutationFn: apiMutation(sdk.setting.delete),
};

const buildSettingQueries = (
  resourceModel: SettingResourceModelName,
  module: SettingModule,
  path?: { id: string },
) => {
  const boundPath = path ? { path } : undefined;
  const updateMany = apiMutation(sdk[module].setting.updateMany, boundPath);
  return {
    resourceModel,
    readManyQueryKey: (query?: SettingListQueryParams): QueryKey =>
      apiQueryOptions(sdk[module].setting.readMany, { ...boundPath, query }).queryKey,
    readManyQueryFn: apiQuery(sdk[module].setting.readMany),
    updateMany: {
      mutationFn: updateMany as (
        vars?: SettingUpdateManyVariables,
      ) => Promise<Awaited<ReturnType<typeof updateMany>>>,
    },
    delete: deleteSetting,
  };
};

export type ResourceSettingQueries = ReturnType<typeof buildSettingQueries>;

/** Tenant-context setting queries for User (me), Organization, OrganizationUser, Space, and SpaceUser. */
export const settingContextQueries = (
  context: TenantContext,
  options?: { ownerModel?: OwnerModel },
): ResourceSettingQueries => {
  const { module, ownerModel, path } = ownerOperationTarget(context, options?.ownerModel);
  return buildSettingQueries(ownerModel, module, path);
};

/** Explicit-target setting queries for Project, Integration, ProjectIntegration, and IntegrationFamily. */
export const settingTargetToQueries = (target: SettingExplicitTarget): ResourceSettingQueries =>
  buildSettingQueries(target.model, lowerFirst(target.model) as ExplicitSettingModule, {
    id: target.id,
  });
