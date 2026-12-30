/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { SourceValues } from '@inixiative/json-rules';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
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
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';

export type EmailTemplateRecord = EmailTemplateReadResponse['data'];
export type EmailTemplateCreateBody = MeCreateEmailTemplateData['body'];
export type EmailTemplateUpdateBody = EmailTemplateUpdateData['body'];
export type EmailTemplatePreviewBody = MePreviewEmailTemplateData['body'];

export type EmailTemplateLensData = {
  source: RuleBuilderSource;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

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

const normalizeLens = (raw: {
  source: unknown;
  sourceValues: unknown;
  decoration: unknown;
}): EmailTemplateLensData => ({
  source: raw.source as RuleBuilderSource,
  sourceValues: raw.sourceValues as SourceValues[],
  decoration: raw.decoration as Decoration,
});

export const emailTemplateQueries = (context: TenantContext): EmailTemplateQueries => {
  const { module, path } = ownerOperationTarget(context);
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
      queryKey: ['emailTemplatePreview', context.type, ownerId, body] as const,
      queryFn: async ({ signal }) => (await previewTemplate({ body, signal })).data,
    }),
  };
};
