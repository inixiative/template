/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { loopMarkers } from '@template/ui/lib/email/loopMarkers';

export const wrapInEaches = (
  frames: readonly { eachPath: string; binding: string }[],
  inner: string,
): string =>
  frames.reduceRight((body, frame) => {
    const { open, close } = loopMarkers(frame.eachPath, frame.binding);
    return `${open}${body}${close}`;
  }, inner);
