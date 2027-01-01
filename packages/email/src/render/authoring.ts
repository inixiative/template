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
export { findJsonEnd } from '@template/email/render/conditionParser/findJsonEnd';
export {
  CATEGORIZE,
  DATETIME,
  EACH,
  ELSE,
  ELSE_IF,
  END,
  END_EACH,
  IF,
  isValidBindingIdentifier,
  RESERVED_BINDING_NAMES,
  TOKEN_PATTERN,
  VALUE,
} from '@template/email/render/conditionParser/grammar';
export { parseEachBlock } from '@template/email/render/conditionParser/parseEachBlock';
export type {
  EachBlock,
  ParseBlockOptions,
  SourceRange,
} from '@template/email/render/conditionParser/types';
export {
  type ComponentWrite,
  type DecomposeResult,
  decompose,
  decomposeNodes,
  type ResolveCascade,
  serializeNodesToMjml,
} from '@template/email/render/decompose';
export {
  type EnclosingComponent,
  locateComponentsAt,
} from '@template/email/render/locate/locateComponentsAt';
export {
  type EnclosingEachBlock,
  locateEachBlocksAt,
} from '@template/email/render/locate/locateEachBlocksAt';
export {
  type EmailBlockLocation,
  locateEmailBlocksAt,
} from '@template/email/render/locate/locateEmailBlocksAt';
export {
  type EnclosingIfBlock,
  locateIfBlockAt,
} from '@template/email/render/locate/locateIfBlockAt';
export { locateMjmlParentAt } from '@template/email/render/locate/locateMjmlParentAt';
export {
  type EnclosingSlot,
  locateSlotsAt,
} from '@template/email/render/locate/locateSlotsAt';
export {
  canNestMjml,
  MJML_CHILD_TAGS,
  MJML_INLINE_TEXT_PARENTS,
  MJML_VOID_TAGS,
} from '@template/email/render/mjmlNesting';
export { mjmlPreviewText } from '@template/email/render/mjmlPreviewText';
export type { ComponentNode, Node, SlotNode, TextNode } from '@template/email/render/nodes';
export { parseBlocks } from '@template/email/render/parseBlocks';
export {
  type ComponentRegion,
  collapseComponentBodies,
  collectComponentRegions,
  collectComponentRegionsFromNodes,
  removeSlotOverride,
  slotDefaultContent,
} from '@template/email/render/regions';
export {
  SYSTEM_TOKENS,
  type SystemToken,
  type SystemTokenName,
} from '@template/email/render/systemTokens';
export { tokenGuardedByPresenceCheck } from '@template/email/render/tokenGuardedByPresenceCheck';
