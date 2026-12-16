/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { countedNoun } from '@template/ui/lib/email/countedNoun';

export const renderWarningNoticeLabel = (renderWarningCount: number): string =>
  `${countedNoun(renderWarningCount, 'render warning')} above — preflight counts those as errors.`;
