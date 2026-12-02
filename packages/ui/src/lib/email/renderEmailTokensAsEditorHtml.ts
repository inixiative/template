/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { readFieldToken, readTokenGuardedByPresenceCheck } from '@template/email/render/authoring';
import { emailDirectiveEnd } from '@template/ui/lib/email/emailDirectiveEnd';
import type { EmailFieldAttrs } from '@template/ui/lib/email/emailEditorDocumentTypes';
import { escape as escapeHtml } from 'lodash-es';

const fieldSpan = ({ expr, fallback }: EmailFieldAttrs) =>
  `<span data-email-field="${escapeHtml(expr)}"${fallback === null ? '' : ` data-fallback="${escapeHtml(fallback)}"`}></span>`;

export const renderEmailTokensAsEditorHtml = (
  source: string,
  renderOther: (at: number) => { html: string; next: number },
): string => {
  let out = '';
  let at = 0;
  while (at < source.length) {
    const guarded = source.startsWith('{{#', at)
      ? readTokenGuardedByPresenceCheck(source, at)
      : null;
    if (guarded) {
      out += fieldSpan({ expr: guarded.path, fallback: guarded.fallback });
      at = guarded.end;
      continue;
    }
    if (source.startsWith('{{#', at)) {
      const end = emailDirectiveEnd(source, at) ?? source.length;
      out += `<span data-email-raw="${escapeHtml(source.slice(at, end))}"></span>`;
      at = end;
      continue;
    }
    const token = readFieldToken(source, at);
    if (token) {
      out += fieldSpan({ expr: token.expr, fallback: null });
      at += token.length;
      continue;
    }
    const other = renderOther(at);
    out += other.html;
    at = other.next;
  }
  return out;
};
