/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { decodeHtmlEntities } from '@template/email/render/decodeHtmlEntities';
import { mjmlPreviewSource } from '@template/email/render/mjmlPreviewSource';

export const mjmlPreviewText = (mjml: string): string =>
  decodeHtmlEntities(mjmlPreviewSource(mjml));
