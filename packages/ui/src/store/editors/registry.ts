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
import { emptyEmailComponentDraft } from '@template/ui/store/editors/drafts/emailComponent';
import { emptyEmailTemplateDraft } from '@template/ui/store/editors/drafts/emailTemplate';
import { emptyInquiryDraft } from '@template/ui/store/editors/drafts/inquiry';
import {
  emptyInquiryResolutionDraft,
  type InquiryResolutionDraftInput,
} from '@template/ui/store/editors/drafts/inquiryResolution';
import { emptyIntegrationDraft } from '@template/ui/store/editors/drafts/integration';
import { emptyIntegrationResourceDraft } from '@template/ui/store/editors/drafts/integrationResource';
import { emptyProjectDraft } from '@template/ui/store/editors/drafts/project';
import { emptyProjectIntegrationDraft } from '@template/ui/store/editors/drafts/projectIntegration';
import { emptyProjectIntegrationResourceDraft } from '@template/ui/store/editors/drafts/projectIntegrationResource';
import { emptySegmentDraft } from '@template/ui/store/editors/drafts/segment';
import { emptyTokenDraft } from '@template/ui/store/editors/drafts/token';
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

export type EditorDefinition<T extends object, M extends ModelName = ModelName, I = undefined> = {
  model: M;
  emptyDraft: (input: I) => T;
  secretFields?: readonly string[];
  coalesceMs?: number;
  maxVersions?: number;
  readonly _type?: T;
  readonly _input?: I;
};

const defineEditor = <T extends object, M extends ModelName = ModelName, I = undefined>(
  definition: Omit<EditorDefinition<T, M, I>, '_type' | '_input'>,
): EditorDefinition<T, M, I> => definition;

export const EDITOR_REGISTRY = {
  emailTemplate: defineEditor<EmailTemplateEditorDraft, 'EmailTemplate'>({
    model: 'EmailTemplate',
    emptyDraft: emptyEmailTemplateDraft,
  }),
  emailComponent: defineEditor<EmailComponentEditorDraft, 'EmailComponent'>({
    model: 'EmailComponent',
    emptyDraft: emptyEmailComponentDraft,
  }),
  segment: defineEditor<SegmentEditorDraft, 'Segment'>({
    model: 'Segment',
    emptyDraft: emptySegmentDraft,
  }),
  integration: defineEditor<IntegrationEditorDraft, 'Integration'>({
    model: 'Integration',
    emptyDraft: emptyIntegrationDraft,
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
    emptyDraft: emptyIntegrationResourceDraft,
  }),
  project: defineEditor<ProjectEditorDraft, 'Project'>({
    model: 'Project',
    emptyDraft: emptyProjectDraft,
  }),
  projectIntegration: defineEditor<ProjectIntegrationEditorDraft, 'ProjectIntegration'>({
    model: 'ProjectIntegration',
    emptyDraft: emptyProjectIntegrationDraft,
  }),
  projectIntegrationResource: defineEditor<
    ProjectIntegrationResourceEditorDraft,
    'ProjectIntegrationResource'
  >({
    model: 'ProjectIntegrationResource',
    emptyDraft: emptyProjectIntegrationResourceDraft,
  }),
  token: defineEditor<TokenEditorDraft, 'Token'>({
    model: 'Token',
    emptyDraft: emptyTokenDraft,
    secretFields: ['key', 'rawKey', 'token'],
  }),
  inquiry: defineEditor<InquiryEditorDraft, 'Inquiry', InquiryEditorDraft['type']>({
    model: 'Inquiry',
    emptyDraft: emptyInquiryDraft,
  }),
  inquiryResolution: defineEditor<
    InquiryResolutionEditorDraft,
    'Inquiry',
    InquiryResolutionDraftInput
  >({
    model: 'Inquiry',
    emptyDraft: emptyInquiryResolutionDraft,
  }),
} as const;

export type EditorName = keyof typeof EDITOR_REGISTRY;

export type EditorDraftOf<K extends EditorName> =
  (typeof EDITOR_REGISTRY)[K] extends EditorDefinition<infer T, ModelName, infer _I> ? T : never;

export type EditorDraftInputOf<K extends EditorName> =
  (typeof EDITOR_REGISTRY)[K] extends EditorDefinition<object, ModelName, infer I> ? I : never;

export type EditorHasDefaultDraft<K extends EditorName> =
  undefined extends EditorDraftInputOf<K> ? true : false;

export type EditorModelOf<K extends EditorName> = (typeof EDITOR_REGISTRY)[K]['model'];

export type EditorPartyOf<K extends EditorName> =
  EditorModelOf<K> extends PolymorphicModel ? PolymorphicPartyOf<EditorModelOf<K>> : string;

export type EditorRequiresParty<K extends EditorName> =
  EditorModelOf<K> extends PolymorphicModel
    ? Exclude<PolymorphicPartyOf<EditorModelOf<K>>, 'owner'> extends never
      ? false
      : true
    : false;

export type EditorKeyOf<K extends EditorName> = EditorKey<EditorPartyOf<K>, EditorRequiresParty<K>>;

export const defaultDraftOf = (definition: {
  emptyDraft: (...args: never[]) => unknown;
}): unknown => {
  const factory = definition.emptyDraft as () => unknown;
  return factory.length === 0 ? factory() : undefined;
};

export const editorDefaultDraft = <K extends EditorName>(
  namespace: K,
): EditorDraftOf<K> | undefined =>
  defaultDraftOf(EDITOR_REGISTRY[namespace]) as EditorDraftOf<K> | undefined;

export function editorEmptyDraft<K extends EditorName>(
  namespace: K,
  ...args: undefined extends EditorDraftInputOf<K>
    ? [overrides?: Partial<EditorDraftOf<K>>]
    : [input: EditorDraftInputOf<K>, overrides?: Partial<EditorDraftOf<K>>]
): EditorDraftOf<K> {
  const factory = EDITOR_REGISTRY[namespace].emptyDraft as (input?: unknown) => EditorDraftOf<K>;
  const [base, overrides] =
    factory.length === 0
      ? [factory(), args[0] as Partial<EditorDraftOf<K>> | undefined]
      : [factory(args[0]), args[1] as Partial<EditorDraftOf<K>> | undefined];
  return overrides ? { ...base, ...overrides } : base;
}
