/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { decodeHtmlEntities } from '@template/email/render/decodeHtmlEntities';
import { readMjmlPreviewSource } from '@template/email/render/readMjmlPreviewSource';

export const readMjmlPreviewText = (mjml: string): string =>
  decodeHtmlEntities(readMjmlPreviewSource(mjml));
