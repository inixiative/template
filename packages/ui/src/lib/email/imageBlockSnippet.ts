/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { encodeHtmlEntities } from '@template/email/render/authoring';

export const imageBlockSnippet = (url: string, alt?: string): string => {
  const description = alt === undefined ? '' : ' alt="' + encodeHtmlEntities(alt) + '"';
  return '<mj-image src="' + encodeHtmlEntities(url) + '"' + description + ' />';
};
