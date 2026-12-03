/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { type MjmlTag, scanTags } from '@template/email/render/authoring';

export const tagContainingOffset = (source: string, offset: number): MjmlTag | undefined =>
  scanTags(source).find((tag) => tag.from < offset && (tag.to === -1 || tag.to > offset));
