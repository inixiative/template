/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { renderEmailTokensAsEditorHtml } from '@template/ui/lib/email/renderEmailTokensAsEditorHtml';
import { escape as escapeHtml } from 'lodash-es';

export const plainToEditorHtml = (text: string): string =>
  `<p>${renderEmailTokensAsEditorHtml(text, (at) => ({ html: escapeHtml(text[at] ?? ''), next: at + 1 }))}</p>`;
