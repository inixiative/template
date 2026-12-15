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
export { parseEachBlock } from '@template/email/render/conditionParser/parseEachBlock';
export { parseIfBlock } from '@template/email/render/conditionParser/parseIfBlock';
export type { EachBlock, IfBlock } from '@template/email/render/conditionParser/types';
export {
  type ComponentWrite,
  type DecomposeResult,
  decompose,
  decomposeNodes,
  type ResolveCascade,
  serializeNodesToMjml,
} from '@template/email/render/decompose';
export { maskHtmlComments } from '@template/email/render/maskHtmlComments';
export { canNestMjml, MJML_CHILD_TAGS } from '@template/email/render/mjmlNesting';
export { mjmlPreviewText } from '@template/email/render/mjmlPreviewText';
export type {
  ComponentNode,
  Node,
  SlotNode,
  TextNode,
} from '@template/email/render/nodes';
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
