/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import type { BlockSpan } from '@template/email/render/authoring';
import { keyBy } from 'lodash-es';

export type BlockSpansByStart = Readonly<Record<number, BlockSpan>>;

export const blockSpansByStart = (spans: BlockSpan[]): BlockSpansByStart => keyBy(spans, 'from');
