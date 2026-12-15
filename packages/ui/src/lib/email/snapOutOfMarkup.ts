/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { snapOutOfMarker } from '@template/ui/lib/email/snapOutOfMarker';
import { snapOutOfTag } from '@template/ui/lib/email/snapOutOfTag';

export const snapOutOfMarkup = (doc: string, offset: number): number =>
  snapOutOfTag(doc, snapOutOfMarker(doc, offset));
