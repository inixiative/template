/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses primitive:ui
 */
import { describe, expect, it } from 'bun:test';
import { emailPreviewDocument } from '@template/ui/components/email/EmailPreview';

describe('emailPreviewDocument', () => {
  it('prepends CSP and strips scripts, embeds, SMIL animations, and link navigation', () => {
    const html = emailPreviewDocument(`<!doctype html><html><head>
      <meta http-equiv="refresh" content="0;url=https://evil.example">
      <link rel="stylesheet" href="https://evil.example/a.css">
      <base href="https://evil.example/">
      <script>alert(1)</script>
    </head><body>
      <a href="https://example.com">Visit</a>
      <svg><a xlink:href="https://evil.example"><set attributeName="href" to="https://evil.example" /><animate attributeName="href" to="https://evil.example" /><text>Svg</text></a></svg>
      <iframe src="https://example.com"></iframe>
      <p>Hello</p>
    </body></html>`);

    expect(html).toStartWith('<!doctype html>');
    expect(html).toContain('Content-Security-Policy');
    expect(html).toContain("default-src 'none'");
    expect(html).not.toContain('<script');
    expect(html).not.toContain('http-equiv="refresh"');
    expect(html).not.toContain('<link');
    expect(html).not.toContain('<base');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('<set');
    expect(html).not.toContain('<animate');
    expect(html).not.toContain('href=');
    expect(html).toContain('<p>Hello</p>');
  });
});
