/**
 * @atlas
 * @kind registry, store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { Condition } from '@inixiative/json-rules';
import type { PolymorphicPartyOf } from '@template/db/registries/falsePolymorphism';
import type { PolymorphicModel } from '@template/db/registries/polymorphicSchemaTypes';
import type { ModelName } from '@template/db/utils/modelNames';
import type {
  InquiryResolveData,
  IntegrationCreateIntegrationResourceData,
  IntegrationCreateManyProjectIntegrationsData,
  MeCreateEmailComponentData,
  MeCreateEmailTemplateData,
  MeCreateInquiryData,
  MeCreateIntegrationData,
  MeCreateProjectData,
  MeCreateSegmentData,
  MeCreateTokenData,
  ProjectCreateProjectIntegrationData,
} from '@template/sdk';
import type { EditorKey } from '@template/ui/store/editors/editorKey';

export type EditorEntitlementInput = Omit<
  NonNullable<MeCreateTokenData['body']['entitlements']>[number],
  'where'
> & {
  where?: Condition;
};

export type EmailTemplateEditorDraft = MeCreateEmailTemplateData['body'];
export type EmailComponentEditorDraft = MeCreateEmailComponentData['body'];
export type SegmentEditorDraft = Omit<MeCreateSegmentData['body'], 'conditions'> & {
  conditions: Condition;
};
export type IntegrationEditorDraft = Omit<MeCreateIntegrationData['body'], 'entitlements'> & {
  entitlements?: EditorEntitlementInput[];
};
export type IntegrationResourceEditorDraft = IntegrationCreateIntegrationResourceData['body'];
export type ProjectEditorDraft = MeCreateProjectData['body'];
export type ProjectIntegrationResourceEditorDraft = NonNullable<
  IntegrationCreateManyProjectIntegrationsData['body'][number]['projectIntegrationResources']
>[number];
export type ProjectIntegrationEditorDraft = Partial<ProjectCreateProjectIntegrationData['body']> &
  IntegrationCreateManyProjectIntegrationsData['body'][number];
export type TokenEditorDraft = Omit<MeCreateTokenData['body'], 'entitlements'> & {
  entitlements?: EditorEntitlementInput[];
};
export type InquiryEditorDraft = MeCreateInquiryData['body'];
export type InquiryResolutionEditorDraft = InquiryResolveData['body'];

export type EditorDefinition<T extends object, M extends ModelName = ModelName> = {
  model: M;
  secretFields?: readonly string[];
  coalesceMs?: number;
  maxVersions?: number;
  readonly _type?: T;
};

const defineEditor = <T extends object, M extends ModelName = ModelName>(
  definition: Omit<EditorDefinition<T, M>, '_type'>,
): EditorDefinition<T, M> => definition;

// Single source of truth for every model namespace in `useAppStore.editors`.
// Adding an entry here registers its type, store slice, secret-field guard, and logout clearAll().
export const EDITOR_REGISTRY = {
  emailTemplate: defineEditor<EmailTemplateEditorDraft, 'EmailTemplate'>({
    model: 'EmailTemplate',
  }),
  emailComponent: defineEditor<EmailComponentEditorDraft, 'EmailComponent'>({
    model: 'EmailComponent',
  }),
  segment: defineEditor<SegmentEditorDraft, 'Segment'>({
    model: 'Segment',
  }),
  integration: defineEditor<IntegrationEditorDraft, 'Integration'>({
    model: 'Integration',
    secretFields: [
      'credentials',
      'secret',
      'secrets',
      'clientSecret',
      'apiKey',
      'accessToken',
      'refreshToken',
      'idToken',
      'privateKey',
      'password',
      'webhookSecret',
      'signingSecret',
    ],
  }),
  integrationResource: defineEditor<IntegrationResourceEditorDraft, 'IntegrationResource'>({
    model: 'IntegrationResource',
  }),
  project: defineEditor<ProjectEditorDraft, 'Project'>({
    model: 'Project',
  }),
  projectIntegration: defineEditor<ProjectIntegrationEditorDraft, 'ProjectIntegration'>({
    model: 'ProjectIntegration',
  }),
  projectIntegrationResource: defineEditor<
    ProjectIntegrationResourceEditorDraft,
    'ProjectIntegrationResource'
  >({
    model: 'ProjectIntegrationResource',
  }),
  token: defineEditor<TokenEditorDraft, 'Token'>({
    model: 'Token',
    secretFields: ['key', 'rawKey', 'token'],
  }),
  inquiry: defineEditor<InquiryEditorDraft, 'Inquiry'>({
    model: 'Inquiry',
  }),
  inquiryResolution: defineEditor<InquiryResolutionEditorDraft, 'Inquiry'>({
    model: 'Inquiry',
  }),
} as const;

export type EditorName = keyof typeof EDITOR_REGISTRY;

export type EditorDraftOf<K extends EditorName> =
  (typeof EDITOR_REGISTRY)[K] extends EditorDefinition<infer T, ModelName> ? T : never;

export type EditorModelOf<K extends EditorName> = (typeof EDITOR_REGISTRY)[K]['model'];

export type EditorPartyOf<K extends EditorName> =
  EditorModelOf<K> extends PolymorphicModel ? PolymorphicPartyOf<EditorModelOf<K>> : string;

export type EditorKeyOf<K extends EditorName> = EditorKey<EditorPartyOf<K>>;
