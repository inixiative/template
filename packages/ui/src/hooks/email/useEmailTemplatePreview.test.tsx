/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { buildUser } from '@template/db/test';
import { useEmailTemplatePreview } from '@template/ui/hooks/email/useEmailTemplatePreview';
import { useAppStore } from '@template/ui/store';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

type RecordedRequest = { url: string; body: Record<string, unknown> };
type Finding = { code: string; severity: 'error' | 'warning'; message: string };

const SUBJECT_MISSING: Finding = {
  code: 'subject.missing',
  severity: 'error',
  message: 'The email renders with no subject.',
};
const SETTLED = { timeout: 3000 };

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const previewResponse = (findings: Finding[]) =>
  jsonResponse({
    data: {
      html: '<html>rendered</html>',
      subject: 'Hi',
      previewText: 'Peek',
      findings,
      summary: {
        errors: findings.filter((finding) => finding.severity === 'error').length,
        warnings: findings.filter((finding) => finding.severity !== 'error').length,
      },
    },
  });

const initialState = useAppStore.getState();

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let client: QueryClient;
let requests: RecordedRequest[];

const stubFetch = (handler: (request: RecordedRequest) => Response | Promise<Response>) => {
  const intercept = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : new Request(input, init);
    const text = await request.clone().text();
    const recorded = { url: request.url, body: text ? JSON.parse(text) : {} };
    requests.push(recorded);
    return handler(recorded);
  };
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(intercept, { preconnect: fetch.preconnect }),
  );
};

const respondWith = (findings: Finding[]) => stubFetch(() => previewResponse(findings));

type PreviewArgs = Parameters<typeof useEmailTemplatePreview>[0];

const defaultArgs: PreviewArgs = {
  context: { type: 'user' },
  draft: { mjml: '<mjml/>', subject: 'Hi', slug: 'welcome' },
  enabled: true,
  resetKey: 'a',
};

const withDraft = (draft: Partial<PreviewArgs['draft']>, over: Partial<PreviewArgs> = {}) => ({
  ...defaultArgs,
  ...over,
  draft: { ...defaultArgs.draft, ...draft },
});

const renderPreview = (initialProps: PreviewArgs = defaultArgs) =>
  renderHook((args: PreviewArgs) => useEmailTemplatePreview(args), {
    initialProps,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

const pathOf = (request: RecordedRequest | undefined) => new URL(request?.url ?? '').pathname;

beforeEach(async () => {
  const { entity: user } = await buildUser();
  useAppStore.setState((state) => ({
    auth: {
      ...state.auth,
      user: user.__serialize() as unknown as typeof state.auth.user,
      isAuthenticated: true,
    },
  }));
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  requests = [];
});

afterEach(() => {
  fetchSpy?.mockRestore();
  useAppStore.setState(initialState);
  cleanup();
});

describe('useEmailTemplatePreview', () => {
  it('renders the draft at the owner and reports its findings from the same call', async () => {
    respondWith([SUBJECT_MISSING]);

    const { result } = renderPreview();

    await waitFor(() => expect(result.current.html).toBe('<html>rendered</html>'), SETTLED);
    expect(pathOf(requests[0])).toBe('/api/v1/me/emailTemplates/preview');
    expect(requests).toHaveLength(1);
    expect(requests[0]?.body).toEqual({ mjml: '<mjml/>', subject: 'Hi', slug: 'welcome' });
    expect(result.current.previewText).toBe('Peek');
    expect(result.current.report?.groups.map((group) => group.code)).toEqual(['subject.missing']);
    expect(result.current.report?.summary).toEqual({ errors: 1, warnings: 0 });
  });

  it("previews against the organization, or the admin route at the context's platform tier", async () => {
    respondWith([]);

    const organization = renderPreview({
      ...defaultArgs,
      context: { type: 'organization', organization: { id: 'org-1' } } as PreviewArgs['context'],
    });
    await waitFor(() => expect(organization.result.current.report).not.toBeNull(), SETTLED);
    const admin = renderPreview({
      ...defaultArgs,
      context: { type: 'admin', ownerModel: 'admin' },
    });
    await waitFor(() => expect(admin.result.current.report).not.toBeNull(), SETTLED);

    expect(requests.map(pathOf)).toEqual([
      '/api/v1/organization/org-1/emailTemplates/preview',
      '/api/admin/emailTemplate/preview',
    ]);
    expect(requests[1]?.body.ownerModel).toBe('admin');
  });

  it('leaves the slug off a draft that has never been saved', async () => {
    respondWith([]);

    const { result } = renderPreview(withDraft({ slug: undefined }));

    await waitFor(() => expect(result.current.report?.groups).toEqual([]), SETTLED);
    expect(requests[0]?.body).toEqual({ mjml: '<mjml/>', subject: 'Hi' });
  });

  it('drops render warnings from the list but counts them, and the summary still includes them', async () => {
    respondWith([
      { code: 'render.warning', severity: 'error', message: 'empty each' },
      SUBJECT_MISSING,
    ]);

    const { result } = renderPreview();

    await waitFor(() => expect(result.current.report?.groups).toHaveLength(1), SETTLED);
    expect(result.current.report?.renderWarningCount).toBe(1);
    expect(result.current.report?.summary).toEqual({ errors: 2, warnings: 0 });
  });

  it('flags the shown result as stale while the author is still typing', async () => {
    respondWith([SUBJECT_MISSING]);

    const { result, rerender } = renderPreview();
    await waitFor(() => expect(result.current.report).not.toBeNull(), SETTLED);
    expect(result.current.isStale).toBe(false);

    rerender(withDraft({ mjml: '<mjml>edited</mjml>' }));
    expect(result.current.isStale).toBe(true);
    expect(result.current.preflightStatus).toBe('pending');
    await waitFor(() => expect(result.current.isStale).toBe(false), SETTLED);
    expect(requests.at(-1)?.body.mjml).toBe('<mjml>edited</mjml>');
  });

  it('never previews one owner’s draft at a different owner, even with the same reset key', async () => {
    respondWith([]);
    const { result, rerender } = renderPreview({
      ...defaultArgs,
      context: { type: 'admin', ownerModel: 'default' },
    });
    await waitFor(() => expect(result.current.report).not.toBeNull(), SETTLED);
    rerender(
      withDraft(
        { mjml: '<mjml>New</mjml>', subject: 'New', slug: 'other' },
        { context: { type: 'admin', ownerModel: 'admin' } },
      ),
    );
    expect(result.current.html).toBeNull();
    await act(async () => {
      await result.current.refresh();
    });
    await waitFor(() => expect(requests.at(-1)?.body.subject).toBe('New'), SETTLED);
    expect(
      requests.map(({ body }) => [body.ownerModel, body.slug, body.subject, body.mjml]),
    ).toEqual([
      ['default', 'welcome', 'Hi', '<mjml/>'],
      ['admin', 'other', 'New', '<mjml>New</mjml>'],
    ]);
  });

  it('re-checks on demand even when nothing in the draft changed', async () => {
    respondWith([]);

    const { result } = renderPreview();
    await waitFor(() => expect(result.current.report).not.toBeNull(), SETTLED);
    await act(async () => {
      await result.current.refresh();
    });

    expect(requests).toHaveLength(2);
  });

  it('surfaces a failed render instead of an empty verdict', async () => {
    stubFetch(() => jsonResponse({ message: 'Preview exploded' }, 500));

    const { result } = renderPreview();

    await waitFor(() => expect(result.current.errorMessage).toBe('Preview exploded'), SETTLED);
    expect(result.current.preflightStatus).toBe('failed');
    expect(result.current.report).toBeNull();
  });

  it.each([
    [[], 'ready'],
    [[SUBJECT_MISSING], 'blocked'],
    [[{ ...SUBJECT_MISSING, severity: 'warning' as const }], 'warnings'],
  ] as const)('uses the current preview for readiness %j', async (findings, status) => {
    respondWith([...findings]);
    const { result } = renderPreview();
    await waitFor(() => expect(result.current.preflightStatus).toBe(status), SETTLED);
    expect(requests).toHaveLength(1);
  });

  it('stays quiet while disabled', async () => {
    respondWith([]);

    renderPreview({ ...defaultArgs, enabled: false });
    await new Promise((resolve) => setTimeout(resolve, 800));

    expect(requests).toHaveLength(0);
  });
});
