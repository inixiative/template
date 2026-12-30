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
export {
  type EmailTemplateComponentResolution,
  fetchComponentResolutionOfTemplate,
} from './fetchComponentResolutionOfTemplate';
export { fetchComponentsThroughOwnerCascade } from './fetchComponentsThroughOwnerCascade';
export { fetchDownstreamComponentScopes } from './fetchDownstreamComponentScopes';
export {
  type EmailComponentDeleteImpact,
  fetchEmailComponentDeleteImpact,
} from './fetchEmailComponentDeleteImpact';
export {
  type EmailTemplateDeleteImpact,
  fetchEmailTemplateDeleteImpact,
} from './fetchEmailTemplateDeleteImpact';
export { fetchEmailTemplatesResolvingComponents } from './fetchEmailTemplatesResolvingComponents';
export { fetchExistingTargetsOfComposedTemplate } from './fetchExistingTargetsOfComposedTemplate';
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
  makeOwnerCascadeHydrateBodyResolver,
  type ResolveHydrateBodies,
} from './hydrateEmailComponentTags';
export { hydrateEmailRow, hydrateEmailRows } from './hydrateEmailRows';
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
  type EmailOwnerRef,
  emailCascadeBindings,
  emailLensOwnerOf,
  fetchersPerOwnerTier,
  ownerCascade,
  ownerCascadeBindCondition,
  ownerScopeKey,
  ownerScopeOfRow,
  ownerWhere,
  parentOwner,
} from './owner';
export { ownerCascadeWhere } from './ownerCascadeWhere';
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
  validateEmailTemplateSave,
} from './save';
export { saveComponents } from './saveComponents';
export {
  type SaveComponentInput,
  type SaveComponentOptions,
  type SaveComponentResult,
  saveEmailComponent,
} from './saveEmailComponent';
export { SYSTEM_TOKENS, type SystemToken, type SystemTokenName } from './systemTokens';
export {
  type EmailModel,
  EmailModels,
  type EmailModelType,
  type OwnerScope,
} from './types';
