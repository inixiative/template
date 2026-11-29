import { describe, expect, it } from 'bun:test';
import {
  batchQuery,
  contactDelete,
  contactInfo,
  contactInfoQueryKey,
  inquiryInfoQueryKey,
  meReadManyOrganizations,
  meReadManyOrganizationsInfiniteQueryKey,
  meReadManyOrganizationsQueryKey,
  organizationReadManyArtifacts,
  organizationReadManyArtifactsQueryKey,
} from '@template/sdk';
import {
  decodePercentEncodedBatchReferences,
  tokenizeBatchInterpolation,
} from '@template/shared/batchInterpolation';

const searchTheRouteReceives = (path: string) => {
  const literal = tokenizeBatchInterpolation(decodePercentEncodedBatchReferences(path))
    .map((token) => (token.kind === 'text' ? token.value : token.raw))
    .join('');
  return new URL(literal, 'http://batch').searchParams.get('searchFields[name][contains]');
};

describe('batchQuery', () => {
  it('builds the path and query key from the SDK function, without sending anything', () => {
    const query = batchQuery(meReadManyOrganizations, meReadManyOrganizationsQueryKey, {
      query: { pageSize: 1000 },
    });
    expect(query.path).toBe('/api/v1/me/organizations?pageSize=1000');
    expect(query.queryKey).toEqual(meReadManyOrganizationsQueryKey({ query: { pageSize: 1000 } }));
  });

  it('fills path parameters and bracket-encodes nested filters', () => {
    const query = batchQuery(organizationReadManyArtifacts, organizationReadManyArtifactsQueryKey, {
      path: { id: 'org-1' },
      query: { searchFields: { name: { contains: 'plan' } } },
    });
    expect(decodeURIComponent(query.path)).toBe(
      '/api/v1/organization/org-1/artifacts?searchFields[name][contains]=plan',
    );
  });

  it('sends user text so the route receives exactly that text, reference-shaped or not', () => {
    for (const search of ['<<0.0.body.data.id>>', 'a<<b', 'x >> y', 'tom<<x>>', '\\<<0.0.id>>']) {
      const query = batchQuery(
        organizationReadManyArtifacts,
        organizationReadManyArtifactsQueryKey,
        { path: { id: 'org-1' }, query: { searchFields: { name: { contains: search } } } },
      );
      expect(searchTheRouteReceives(query.path)).toBe(search);
    }
  });

  it('carries request headers into the batch request, built as a real call builds them', () => {
    const query = batchQuery(meReadManyOrganizations, meReadManyOrganizationsQueryKey, {
      headers: { 'x-request-tag': 'dashboard', 'x-dropped': null, 'x-reference': '<<0.0.id>>' },
    });
    expect(query.headers).toEqual({
      'x-request-tag': 'dashboard',
      'x-reference': '\\<<0.0.id\\>>',
    });
  });

  it('leaves no query string when there are no query options', () => {
    expect(batchQuery(contactInfo, contactInfoQueryKey, {}).path).toBe('/api/v1/contact/info');
  });

  it("refuses a query key that is not the SDK function's own", () => {
    expect(() => batchQuery(contactInfo, inquiryInfoQueryKey, {})).toThrow(
      "the query key is not contactInfo's",
    );
  });

  it('refuses an infinite query key, whose cache entry holds pages, not one response', () => {
    expect(() =>
      batchQuery(meReadManyOrganizations, meReadManyOrganizationsInfiniteQueryKey, {}),
    ).toThrow("the query key is not meReadManyOrganizations's");
  });

  it('refuses a key function that ignores its options', () => {
    expect(() =>
      batchQuery(meReadManyOrganizations, () => meReadManyOrganizationsQueryKey(), {
        query: { pageSize: 1000 },
      }),
    ).toThrow('the query key was not built from these options');
  });

  it('refuses a non-GET SDK function before any request is made', () => {
    expect(() =>
      batchQuery(contactDelete, () => contactInfoQueryKey(), { path: { id: 'contact-1' } }),
    ).toThrow('it called client.delete');
  });
});
