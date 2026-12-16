/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useCreateEmailTemplateMutation } from '@template/ui/hooks/email/useCreateEmailTemplateMutation';
import { useDeleteEmailTemplateMutation } from '@template/ui/hooks/email/useDeleteEmailTemplateMutation';
import { useEmailTemplates } from '@template/ui/hooks/email/useEmailTemplates';
import { useUpdateEmailTemplateMutation } from '@template/ui/hooks/email/useUpdateEmailTemplateMutation';
import { emailAuthoringQueries } from '@template/ui/lib/email/emailAuthoringQueries';
import { emailTemplateContextQueries } from '@template/ui/lib/email/emailTemplateContextQueries';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

type RecordedRequest = { method: string; path: string; search: string; body: unknown };

const context = { type: 'organization', organization: { id: 'org-1' } } as AuthenticatedContext;

const template = (id: string) => ({
  id,
  slug: id,
  name: id,
  locale: 'en',
  kind: 'activity',
  subject: 'Hi',
  mjml: '<mjml />',
  ownership: 'own',
});

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let client: QueryClient;
let requests: RecordedRequest[];

const stubFetch = (handler: (request: RecordedRequest) => Response) => {
  const intercept = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : new Request(input, init);
    const text = await request.clone().text();
    const url = new URL(request.url);
    const recorded = {
      method: request.method,
      path: url.pathname,
      search: url.search,
      body: text ? JSON.parse(text) : undefined,
    };
    requests.push(recorded);
    return handler(recorded);
  };
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(intercept, { preconnect: fetch.preconnect }),
  );
};

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  requests = [];
});

afterEach(() => {
  fetchSpy?.mockRestore();
  cleanup();
});

describe('useEmailTemplates', () => {
  it('stops when a later page fails', async () => {
    stubFetch(({ search }) => {
      if (new URLSearchParams(search).get('page') === '1')
        return jsonResponse({
          data: [template('a')],
          pagination: { page: 1, pageSize: 1000, total: 2, totalPages: 2 },
        });
      return new Response(JSON.stringify({ message: 'Unavailable' }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      });
    });
    const { result } = renderHook(() => useEmailTemplates(context), { wrapper });
    await waitFor(() => expect(requests.length).toBeGreaterThan(1));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(requests).toHaveLength(2);
    expect(result.current.templates[0]?.id).toBe('a');
  });

  it('reads every page of the owner’s templates', async () => {
    stubFetch(({ search }) => {
      const page = new URLSearchParams(search).get('page');
      return jsonResponse({
        data: page === '1' ? [template('a')] : [template('b')],
        pagination: { page: Number(page), pageSize: 1000, total: 2, totalPages: 2 },
      });
    });

    const { result } = renderHook(() => useEmailTemplates(context), { wrapper });

    await waitFor(() => expect(result.current.templates.map((row) => row.id)).toEqual(['a', 'b']));
    expect(requests.map((request) => request.path)).toEqual([
      '/api/v1/organization/org-1/emailTemplates',
      '/api/v1/organization/org-1/emailTemplates',
    ]);
  });
});

describe('email template mutations', () => {
  const listKey = emailTemplateContextQueries(context).readManyQueryKey();

  it('creates under the owner and refreshes its list', async () => {
    stubFetch(() => jsonResponse({ data: template('new') }));
    const invalidate = spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useCreateEmailTemplateMutation(context), { wrapper });
    await act(() =>
      result.current.mutateAsync({ slug: 'new', name: 'New', subject: 'Hi', mjml: '<mjml />' }),
    );

    expect(requests[0]).toMatchObject({
      method: 'POST',
      path: '/api/v1/organization/org-1/emailTemplates',
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: listKey });
    invalidate.mockRestore();
  });

  it('updates by id and refreshes the owner’s list', async () => {
    stubFetch(() => jsonResponse({ data: template('a') }));
    const invalidate = spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useUpdateEmailTemplateMutation(context), { wrapper });
    await act(() => result.current.mutateAsync({ id: 'a', body: { subject: 'Hello' } }));

    expect(requests[0]).toMatchObject({
      method: 'PATCH',
      path: '/api/v1/emailTemplate/a',
      body: { subject: 'Hello' },
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: listKey });
    invalidate.mockRestore();
  });

  it('deletes by id and refreshes the owner’s list', async () => {
    stubFetch(() => new Response(null, { status: 204 }));
    const invalidate = spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useDeleteEmailTemplateMutation(context), { wrapper });
    await act(() => result.current.mutateAsync('a'));

    expect(requests[0]).toMatchObject({ method: 'DELETE', path: '/api/v1/emailTemplate/a' });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: listKey });
    invalidate.mockRestore();
  });
});

describe('at a platform tier', () => {
  const platform = { type: 'admin', ownerModel: 'admin' } as const;

  it('lists the tier through the admin route, carrying the tier and the request headers', async () => {
    stubFetch(() =>
      jsonResponse({
        data: [template('a')],
        pagination: { page: 1, pageSize: 1000, total: 1, totalPages: 1 },
      }),
    );

    const { result } = renderHook(() => useEmailTemplates(platform), { wrapper });

    await waitFor(() => expect(result.current.templates.map((row) => row.id)).toEqual(['a']));
    expect(requests[0]?.path).toBe('/api/admin/emailTemplate');
    expect(new URLSearchParams(requests[0]?.search).get('ownerModel')).toBe('admin');
  });

  it('sends a nested list filter in the bracket query form, as the tenant queries do', async () => {
    stubFetch(() =>
      jsonResponse({ data: [], pagination: { page: 1, pageSize: 10, total: 0, totalPages: 0 } }),
    );

    await emailAuthoringQueries(platform).readMany({
      query: { searchFields: { kind: { in: ['system', 'platform'] } } },
    });

    expect(decodeURIComponent(requests[0]?.search ?? '')).toContain(
      'searchFields[kind][in]=system',
    );
  });

  it('creates at the tier and refreshes that tier’s list', async () => {
    stubFetch(() => jsonResponse({ data: template('new') }));
    const invalidate = spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useCreateEmailTemplateMutation(platform), { wrapper });
    await act(() =>
      result.current.mutateAsync({ slug: 'new', name: 'New', subject: 'Hi', mjml: '<mjml />' }),
    );

    expect(requests[0]).toMatchObject({
      method: 'POST',
      path: '/api/admin/emailTemplate',
      body: { slug: 'new', ownerModel: 'admin' },
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: emailAuthoringQueries(platform).readManyQueryKey(),
    });
    invalidate.mockRestore();
  });
});
