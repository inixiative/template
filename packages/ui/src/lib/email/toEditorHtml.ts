/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { scanTags } from '@template/email/render/authoring';
import { renderEmailTokensAsEditorHtml } from '@template/ui/lib/email/renderEmailTokensAsEditorHtml';

export const toEditorHtml = (inner: string): string =>
  renderEmailTokensAsEditorHtml(inner, (at) => {
    const [tag] = inner[at] === '<' ? scanTags(inner.slice(at)) : [];
    if (tag && tag.from === 0 && tag.to !== -1) {
      return { html: inner.slice(at, at + tag.to), next: at + tag.to };
    }
    return { html: inner[at] ?? '', next: at + 1 };
  });
