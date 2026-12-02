/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { buildUser } from '@template/db/test';
import { useEmailTemplatePreflight } from '@template/ui/hooks/email/useEmailTemplatePreflight';
import { useAppStore } from '@template/ui/store';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

type RecordedRequest = { url: string; body: Record<string, unknown> };

const SUBJECT_MISSING = {
  code: 'subject.missing',
  severity: 'error',
  message: 'The email renders with no subject.',
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const preflightResponse = (findings: { severity: string }[]) =>
  jsonResponse({
    data: {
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

const respondWith = (findings: { severity: string }[]) =>
  stubFetch(() => preflightResponse(findings));

type PreflightArgs = Parameters<typeof useEmailTemplatePreflight>[0];

const defaultArgs: PreflightArgs = {
  context: { type: 'user' },
  draft: { mjml: '<mjml/>', subject: 'Hi', slug: 'welcome' },
  enabled: true,
  resetKey: 'a',
};

const withDraft = (draft: Partial<PreflightArgs['draft']>, over: Partial<PreflightArgs> = {}) => ({
  ...defaultArgs,
  ...over,
  draft: { ...defaultArgs.draft, ...draft },
});

const renderPreflight = (initialProps: PreflightArgs = defaultArgs) =>
  renderHook((args: PreflightArgs) => useEmailTemplatePreflight(args), {
    initialProps,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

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

describe('useEmailTemplatePreflight', () => {
  it('does not call the server until the check is asked for', () => {
    respondWith([]);

    const { result } = renderPreflight();

    expect(requests).toHaveLength(0);
    expect(result.current.report).toBeNull();
  });

  it('sends the slug to the owner’s preflight route so unresolved tokens come back as errors', async () => {
    respondWith([SUBJECT_MISSING]);

    const { result } = renderPreflight();
    act(() => result.current.run());

    await waitFor(() => expect(result.current.report?.groups).toHaveLength(1));
    expect(new URL(requests[0]?.url ?? '').pathname).toBe('/api/v1/me/emailTemplates/preflight');
    expect(requests[0]?.body).toEqual({ mjml: '<mjml/>', subject: 'Hi', slug: 'welcome' });
    expect(result.current.report?.summary).toEqual({ errors: 1, warnings: 0 });
  });

  it('checks against the organization when the editor is scoped to one', async () => {
    respondWith([]);

    const { result } = renderPreflight({
      ...defaultArgs,
      context: { type: 'organization', organization: { id: 'org-1' } } as PreflightArgs['context'],
    });
    act(() => result.current.run());

    await waitFor(() => expect(result.current.report).not.toBeNull());
    expect(new URL(requests[0]?.url ?? '').pathname).toBe(
      '/api/v1/organization/org-1/emailTemplates/preflight',
    );
  });

  it('leaves the slug off a draft that has never been saved', async () => {
    respondWith([]);

    const { result } = renderPreflight(withDraft({ slug: undefined }));
    act(() => result.current.run());

    await waitFor(() => expect(result.current.report?.groups).toEqual([]));
    expect(requests[0]?.body).toEqual({ mjml: '<mjml/>', subject: 'Hi' });
  });

  it('checks what was just saved, under the row identity the server minted', async () => {
    respondWith([]);

    const { result, rerender } = renderPreflight(
      withDraft({ slug: undefined }, { resetKey: 'new-template' }),
    );

    act(() =>
      result.current.runForSaved({ id: 'a', mjml: '<mjml/>', subject: 'Hi', slug: 'welcome' }),
    );
    rerender(defaultArgs);

    await waitFor(() => expect(result.current.report?.groups).toEqual([]));
    expect(requests[0]?.body).toEqual({ mjml: '<mjml/>', subject: 'Hi', slug: 'welcome' });
    expect(result.current.isStale).toBe(false);
  });

  it('drops render warnings from the list but still reports that they exist', async () => {
    respondWith([
      { code: 'render.warning', severity: 'error', message: 'empty each' },
      SUBJECT_MISSING,
    ]);

    const { result } = renderPreflight();
    act(() => result.current.run());

    await waitFor(() => expect(result.current.report?.groups).toHaveLength(1));
    expect(result.current.report?.groups[0]?.code).toBe('subject.missing');
    expect(result.current.report?.renderWarningCount).toBe(1);
    expect(result.current.report?.summary).toEqual({ errors: 2, warnings: 0 });
  });

  it('flags findings that no longer describe the document on screen', async () => {
    respondWith([SUBJECT_MISSING]);

    const { result, rerender } = renderPreflight();
    act(() => result.current.run());
    await waitFor(() => expect(result.current.report?.groups).toHaveLength(1));
    expect(result.current.isStale).toBe(false);

    rerender(withDraft({ mjml: '<mjml>edited</mjml>' }));
    expect(result.current.isStale).toBe(true);
    expect(result.current.report?.groups).toHaveLength(1);
  });

  it('flags a slug edit as stale, because the slug decides the token verdict', async () => {
    respondWith([SUBJECT_MISSING]);

    const { result, rerender } = renderPreflight();
    act(() => result.current.run());
    await waitFor(() => expect(result.current.report?.groups).toHaveLength(1));

    rerender(withDraft({ slug: 'goodbye' }));
    expect(result.current.isStale).toBe(true);
  });

  it('drops the findings when another template is opened, and never re-checks on the way back', async () => {
    respondWith([SUBJECT_MISSING]);

    const { result, rerender } = renderPreflight();
    act(() => result.current.run());
    await waitFor(() => expect(result.current.report?.groups).toHaveLength(1));

    rerender(withDraft({ slug: 'goodbye' }, { resetKey: 'b' }));
    expect(result.current.report).toBeNull();

    rerender(defaultArgs);
    expect(requests).toHaveLength(1);
  });

  it('re-checks on demand even when nothing in the draft changed', async () => {
    respondWith([]);

    const { result } = renderPreflight();
    act(() => result.current.run());
    await waitFor(() => expect(result.current.report).not.toBeNull());

    act(() => result.current.run());
    await waitFor(() => expect(requests).toHaveLength(2));
  });

  it('keeps the previous verdict on screen while the next check is in flight', async () => {
    let release: () => void = () => {};
    let call = 0;
    stubFetch(() => {
      call += 1;
      if (call === 1) return preflightResponse([SUBJECT_MISSING]);
      return new Promise((resolve) => {
        release = () => resolve(preflightResponse([]));
      });
    });

    const { result, rerender } = renderPreflight();
    act(() => result.current.run());
    await waitFor(() => expect(result.current.report?.groups).toHaveLength(1));

    rerender(withDraft({ mjml: '<mjml>edited</mjml>' }));
    act(() => result.current.run());

    await waitFor(() => expect(result.current.isChecking).toBe(true));
    expect(result.current.report?.groups).toHaveLength(1);

    await act(async () => release());
    await waitFor(() => expect(result.current.report?.groups).toEqual([]));
  });

  it('ignores a slower earlier check that lands after a later one', async () => {
    const settle: Array<(response: Response) => void> = [];
    stubFetch(() => new Promise((resolve) => settle.push(resolve)));

    const { result, rerender } = renderPreflight();
    act(() => result.current.run());
    rerender(withDraft({ mjml: '<mjml>edited</mjml>' }));
    act(() => result.current.run());
    await waitFor(() => expect(settle).toHaveLength(2));

    await act(async () => settle[1]?.(preflightResponse([])));
    await act(async () => settle[0]?.(preflightResponse([SUBJECT_MISSING])));

    expect(result.current.report?.groups).toEqual([]);
    expect(result.current.isStale).toBe(false);
  });

  it('ignores a failure from a check the author has already superseded', async () => {
    const settle: Array<(response: Response) => void> = [];
    stubFetch(() => new Promise((resolve) => settle.push(resolve)));

    const { result } = renderPreflight();
    act(() => result.current.run());
    act(() => result.current.run());
    await waitFor(() => expect(settle).toHaveLength(2));

    await act(async () => settle[1]?.(preflightResponse([])));
    await act(async () => settle[0]?.(jsonResponse({ message: 'Preflight exploded' }, 500)));

    expect(result.current.errorMessage).toBeNull();
    expect(result.current.report?.groups).toEqual([]);
  });

  it('surfaces a failed check instead of an empty verdict', async () => {
    stubFetch(() => jsonResponse({ message: 'Preflight exploded' }, 500));

    const { result } = renderPreflight();
    act(() => result.current.run());

    await waitFor(() => expect(result.current.errorMessage).toBe('Preflight exploded'));
    expect(result.current.report).toBeNull();
  });

  it('stays quiet while disabled', () => {
    respondWith([]);

    const { result } = renderPreflight({ ...defaultArgs, enabled: false });
    act(() => result.current.run());

    expect(requests).toHaveLength(0);
  });
});
