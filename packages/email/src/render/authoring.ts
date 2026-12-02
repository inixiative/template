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
export {
  EACH,
  type EachBlock,
  type EachMarker,
  ELSE,
  ELSE_IF,
  END,
  END_EACH,
  eachMarkerAt,
  findJsonEnd,
  IF,
  type IfBlock,
  isValidBindingIdentifier,
  markerEnd,
  parseEachBlock,
  parseIfBlock,
  RESERVED_BINDING_NAMES,
  RESERVED_SCOPE_ROOTS,
  TOKEN_PATTERN,
} from '@template/email/render/conditionParser';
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
export { isGuardFallbackText } from '@template/email/render/isGuardFallbackText';
export { canNestMjml, MJML_CHILD_TAGS } from '@template/email/render/mjmlNesting';
export type {
  BlockSpan,
  ComponentNode,
  Node,
  SlotNode,
  TextNode,
} from '@template/email/render/nodes';
export { parseBlockSpans } from '@template/email/render/parseBlockSpans';
export { parseBlocks } from '@template/email/render/parseBlocks';
export { type FieldToken, readFieldToken } from '@template/email/render/readFieldToken';
export { readInheritedAttribute } from '@template/email/render/readInheritedAttribute';
export { readMjmlPreviewSource } from '@template/email/render/readMjmlPreviewSource';
export { readMjmlPreviewText } from '@template/email/render/readMjmlPreviewText';
export { readTagAttribute } from '@template/email/render/readTagAttribute';
export {
  type GuardedToken,
  readTokenGuardedByPresenceCheck,
} from '@template/email/render/readTokenGuardedByPresenceCheck';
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
export {
  SYSTEM_TOKENS,
  type SystemToken,
  type SystemTokenName,
} from '@template/email/render/systemTokens';
export { type TagAttribute, tagAttributes } from '@template/email/render/tagAttributes';
export { tokenGuardedByPresenceCheck } from '@template/email/render/tokenGuardedByPresenceCheck';
export { VOID_TAGS } from '@template/email/render/voidTags';
export { writeTagAttribute } from '@template/email/render/writeTagAttribute';
