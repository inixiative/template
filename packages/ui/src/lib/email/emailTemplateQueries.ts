/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import {
  type EmailTemplateDeleteImpactResponse,
  type EmailTemplatePreview,
  type EmailTemplateReadResponse,
  type EmailTemplateUpdateData,
  type MeCreateEmailTemplateData,
  type MePreviewEmailTemplateData,
  type MeReadManyEmailTemplatesResponse,
  sdk,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQueryOptions, type QuerySlot } from '@template/ui/lib/apiQueryOptions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { type NormalizedLensData, normalizeLens } from '@template/ui/lib/email/normalizeLens';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';

export type EmailTemplateRecord = EmailTemplateReadResponse['data'];
export type EmailTemplateCreateBody = MeCreateEmailTemplateData['body'];
export type EmailTemplateUpdateBody = EmailTemplateUpdateData['body'];
export type EmailTemplatePreviewBody = MePreviewEmailTemplateData['body'];

export type EmailTemplateLensData = NormalizedLensData;

export type EmailTemplateQueries = {
  list: QuerySlot<MeReadManyEmailTemplatesResponse>;
  create: (body: EmailTemplateCreateBody) => Promise<EmailTemplateRecord>;
  update: (id: string, body: EmailTemplateUpdateBody) => Promise<EmailTemplateRecord>;
  delete: (id: string) => Promise<void>;
  deleteImpact: (id: string) => Promise<EmailTemplateDeleteImpactResponse>;
  readLens: (slug: string, locale?: string) => QuerySlot<EmailTemplateLensData>;
  preview: (body: EmailTemplatePreviewBody) => QuerySlot<EmailTemplatePreview>;
};

const sharedMutations = {
  update: async (id: string, body: EmailTemplateUpdateBody) =>
    (await apiMutation(sdk.emailTemplate.update)({ path: { id }, body })).data,
  delete: async (id: string) => {
    await apiMutation(sdk.emailTemplate.delete)({ path: { id } });
  },
  deleteImpact: async (id: string) =>
    (await apiMutation(sdk.emailTemplate.deleteImpact)({ path: { id } })).data,
};

export const emailTemplateQueries = (
  context: TenantContext,
  options?: { ownerModel?: OwnerModel },
): EmailTemplateQueries => {
  const { module, ownerModel, path } = ownerOperationTarget(context, options?.ownerModel);
  const boundPath = path ? { path } : undefined;
  const createTemplate = apiMutation(sdk[module].emailTemplate.create, boundPath);
  const previewTemplate = apiMutation(sdk[module].emailTemplate.preview, boundPath);
  const ownerId = path?.id ?? useAppStore.getState().auth.user?.id;

  return {
    list: apiQueryOptions(sdk[module].emailTemplate.readMany, boundPath),
    create: async (body) => (await createTemplate({ body })).data,
    ...sharedMutations,
    readLens: (slug, locale) => {
      const slot = apiQueryOptions(sdk[module].emailTemplate.readLens, {
        ...boundPath,
        query: { slug, locale },
      });
      return {
        queryKey: slot.queryKey,
        queryFn: async (ctx) => normalizeLens((await slot.queryFn(ctx)).data),
      };
    },
    preview: (body) => ({
      queryKey: ['emailTemplatePreview', ownerModel, ownerId, body] as const,
      queryFn: async ({ signal }) => (await previewTemplate({ body, signal })).data,
    }),
  };
};
