/**
 * @atlas
 * @kind barrel
 * @partOf feature:email
 * @uses none
 */

export {
  componentTagPattern,
  SLUG_PATTERN as COMPONENT_SLUG_PATTERN,
} from '@template/email/render/blockTags';
export { canGuardToken } from '@template/email/render/canGuardToken';
export { componentLabel } from '@template/email/render/componentLabel';
export { type EachMarker, eachMarkerAt } from '@template/email/render/conditionParser/eachMarkerAt';
export { findJsonEnd } from '@template/email/render/conditionParser/findJsonEnd';
export {
  EACH,
  ELSE,
  ELSE_IF,
  END,
  END_EACH,
  IF,
  isValidBindingIdentifier,
  RESERVED_BINDING_NAMES,
  RESERVED_SCOPE_ROOTS,
  TOKEN_PATTERN,
} from '@template/email/render/conditionParser/grammar';
export { isStructurallyBalanced } from '@template/email/render/conditionParser/isStructurallyBalanced';
export { isUsableLoopBindingName } from '@template/email/render/conditionParser/isUsableLoopBindingName';
export { markerEnd } from '@template/email/render/conditionParser/markerEnd';
export { parseEachBlock } from '@template/email/render/conditionParser/parseEachBlock';
export { parseIfBlock } from '@template/email/render/conditionParser/parseIfBlock';
export type { EachBlock, IfBlock } from '@template/email/render/conditionParser/types';
export { decodeHtmlEntities } from '@template/email/render/decodeHtmlEntities';
export {
  type ComponentWrite,
  type DecomposeResult,
  decompose,
  decomposeNodes,
  type ResolveCascade,
  serializeNodesToMjml,
} from '@template/email/render/decompose';
export { encodeHtmlEntities } from '@template/email/render/encodeHtmlEntities';
export { type FieldToken, fieldTokenAt } from '@template/email/render/fieldTokenAt';
export { isGuardFallbackText } from '@template/email/render/isGuardFallbackText';
export { makeInheritedAttributeLookup } from '@template/email/render/makeInheritedAttributeLookup';
export { maskHtmlComments } from '@template/email/render/maskHtmlComments';
export { canNestMjml, MJML_CHILD_TAGS } from '@template/email/render/mjmlNesting';
export { mjmlPreviewSource } from '@template/email/render/mjmlPreviewSource';
export { mjmlPreviewText } from '@template/email/render/mjmlPreviewText';
export type {
  BlockSpan,
  ComponentNode,
  Node,
  SlotNode,
  TextNode,
} from '@template/email/render/nodes';
export { openTagWithAttribute } from '@template/email/render/openTagWithAttribute';
export { parseBlockSpans } from '@template/email/render/parseBlockSpans';
export { parseBlocks } from '@template/email/render/parseBlocks';
export {
  type ComponentRegion,
  collapseComponentBodies,
  collectComponentRegions,
  collectComponentRegionsFromNodes,
  removeSlotOverride,
  slotDefaultContent,
} from '@template/email/render/regions';
export { scanBodyTags } from '@template/email/render/scanBodyTags';
export { type MjmlTag, scanTags } from '@template/email/render/scanTags';
export { slotTag } from '@template/email/render/slotTag';
export {
  SYSTEM_TOKENS,
  type SystemToken,
  type SystemTokenName,
} from '@template/email/render/systemTokens';
export { type TagAttribute, tagAttributes } from '@template/email/render/tagAttributes';
export { tagAttributeValue } from '@template/email/render/tagAttributeValue';
export { tokenGuardedByPresenceCheck } from '@template/email/render/tokenGuardedByPresenceCheck';
export {
  type GuardedToken,
  tokenGuardedByPresenceCheckAt,
} from '@template/email/render/tokenGuardedByPresenceCheckAt';
export { VOID_TAGS } from '@template/email/render/voidTags';
