/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { expect, test } from 'bun:test';
import { emailPreviewDocument } from '@template/ui/lib/email/emailPreviewDocument';

test('the sample keeps email styles but disables navigation and remote assets', () => {
  const sample = emailPreviewDocument(`<!doctype html><html><head>
    <meta http-equiv="refresh" content="0;url=https://example.com">
    <link rel="stylesheet" href="https://example.com"><style>p{font-size:18px}</style>
    </head><body style="color:red"><a href="https://example.com">Welcome</a>
    <iframe src="https://example.com"></iframe></body></html>`);
  expect(sample).toContain("default-src 'none'");
  expect(sample).toContain('img-src data:');
  expect(sample).toContain('font-size:18px');
  expect(sample).toContain('color:red');
  expect(sample).toContain('Welcome');
  expect(sample).not.toContain('example.com');
});
