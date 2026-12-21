export * from './authoring';
export { BLOCK_TAG, componentTagPattern, SLUG_PATTERN } from './blockTags';
export {
  type ComposeComponentResult,
  type ComposeTemplateResult,
  composeComponent,
  composeTemplate,
} from './compose';
export {
  type ComponentWrite,
  collectSlugs,
  type DecomposeResult,
  decompose,
  decomposeNodes,
  type ResolveCascade,
  serializeNodesToMjml,
} from './decompose';
export { deriveTextFromHtml } from './deriveTextFromHtml';
export { evaluateConditions, type RuleErrorSink } from './evaluateConditions';
export type { RenderIssue, RenderIssueKind } from './evaluateTemplate';
export {
  expandComponentTagsFromOwnerCascade,
  expandComponentTagsWithFetcher,
  type FetchComponents,
} from './expandComponentTags';
export { fetchComponentsThroughOwnerCascade } from './fetchComponentsThroughOwnerCascade';
export {
  type EmailComponentDeleteImpact,
  fetchEmailComponentDeleteImpact,
} from './fetchEmailComponentDeleteImpact';
export {
  type EmailTemplateDeleteImpact,
  fetchEmailTemplateDeleteImpact,
} from './fetchEmailTemplateDeleteImpact';
export { fetchMissingComponentSlugs } from './fetchMissingComponentSlugs';
export {
  fetchComponentThroughOwnerCascade,
  fetchLensThroughOwnerCascade,
  fetchTemplateLens,
  fetchTemplateThroughOwnerCascade,
} from './fetchTemplateThroughOwnerCascade';
export {
  hydrateEmailComponentTags,
  hydrateEmailComponentTagsFromOwnerCascade,
  makeCascadeHydrateBodyResolver,
  type ResolveHydrateBodies,
} from './hydrateEmailComponentTags';
export { type InterpolateOptions, interpolate, type Variables } from './interpolate';
export { isPlatformEmailOwnerModel } from './isPlatformEmailOwnerModel';
export { EACH_MAX_DEPTH, EACH_MAX_ELEMENTS } from './limits';
export {
  type ComponentNode,
  collectSlugsFromNodes,
  isOverrideSlot,
  type Node,
  type SlotNode,
  type TextNode,
} from './nodes';
export {
  EMAIL_OWNER_FIELDS,
  type EmailOwnerRef,
  emailLensOwnerOf,
  fetchersPerOwnerTier,
  ownerCascade,
  ownerScopeKey,
  ownerScopeOfRow,
  ownerWhere,
  parentOwner,
} from './owner';
export { ownerCascadeWhere } from './ownerCascadeWhere';
export { ownerInverseCascadeWhere } from './ownerInverseCascadeWhere';
export { parseBlocks } from './parseBlocks';
export {
  PLATFORM_EMAIL_OWNER_MODELS,
  type PlatformEmailOwnerModel,
} from './platformEmailOwnerModels';
export { recomputeAndStoreMissingComponentSlugs } from './recomputeAndStoreMissingComponentSlugs';
export { sanitizeSubject } from './sanitizeSubject';
export {
  type LensForSlug,
  ownerScopeOf,
  type SaveTemplateInput,
  type SaveTemplateOptions,
  type SaveTemplateResult,
  saveEmailTemplate,
  type ValidatedTemplateSave,
  validateEmailTemplateSave,
} from './save';
export {
  persistValidatedComponents,
  saveComponents,
  validateComponentDraftAndDeriveExpectations,
} from './saveComponents';
export {
  type SaveComponentInput,
  type SaveComponentOptions,
  type SaveComponentResult,
  saveEmailComponent,
  type ValidatedComponentSave,
  validateEmailComponentSave,
} from './saveEmailComponent';
export { SYSTEM_TOKENS, type SystemToken, type SystemTokenName } from './systemTokens';
export {
  type EmailModel,
  EmailModels,
  type EmailModelType,
  type OwnerScope,
} from './types';
