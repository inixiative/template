/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { decodeHtmlEntities, mjmlPreviewSource } from '@template/email/render/authoring';
import { mapEmailTextRuns } from '@template/ui/lib/email/mapEmailTextRuns';

export const editablePreviewText = (mjml: string): string =>
  mapEmailTextRuns(mjmlPreviewSource(mjml), decodeHtmlEntities);
