/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { decodeHtmlEntities, readMjmlPreviewSource } from '@template/email/render/authoring';
import { mapEmailTextRuns } from '@template/ui/lib/email/mapEmailTextRuns';

export const readPreviewText = (mjml: string): string =>
  mapEmailTextRuns(readMjmlPreviewSource(mjml), decodeHtmlEntities);
