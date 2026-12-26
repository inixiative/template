/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
const policy =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

export const emailPreviewDocument = (html: string) => {
  const content = document.implementation.createHTMLDocument().createElement('html');
  content.innerHTML = html;
  for (const node of content.querySelectorAll('script,meta,link,base,iframe,object,embed'))
    node.remove();
  for (const node of content.querySelectorAll('a,area')) {
    node.removeAttribute('href');
    node.removeAttribute('xlink:href');
  }
  const meta = content.ownerDocument.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy';
  meta.content = policy;
  content.prepend(meta);
  return `<!doctype html>${content.outerHTML}`;
};
