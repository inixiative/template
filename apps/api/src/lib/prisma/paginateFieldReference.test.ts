import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import { db } from '@template/db';
import type { Contact, Organization } from '@template/db/generated/client/client';
import { lensFor } from '@template/db/lens';
import { cleanupTouchedTables, createContact, createOrganization } from '@template/db/test';
import { cursorPaginate, paginate } from '#/lib/prisma/paginate';
import { readRoute } from '#/lib/routeTemplates';
import { makeController } from '#/lib/utils/makeController';
import { Modules } from '#/modules/modules';
import { createTestApp } from '#tests/createTestApp';
import { get, parseErrorBody, parseSuccessBody } from '#tests/utils/request';

const filterLens = {
  parent: lensFor('Contact'),
  root: {
    picks: ['id', 'label', 'valueKey', 'organizationId', 'createdAt', 'updatedAt'],
    relations: {
      organization: { picks: ['createdAt', 'updatedAt', 'name'] },
    },
  },
};

const offsetRoute = readRoute({
  model: Modules.contact,
  action: 'fieldReferenceProbe',
  skipId: true,
  many: true,
  paginate: true,
  public: true,
  filterLens,
  responseSchema: z.object({ id: z.string(), label: z.string().nullable() }),
});

const cursorRoute = readRoute({
  model: Modules.contact,
  action: 'fieldReferenceCursorProbe',
  skipId: true,
  many: true,
  paginate: 'cursor',
  public: true,
  filterLens,
  responseSchema: z.object({ id: z.string(), label: z.string().nullable() }),
});

const protectedRoute = readRoute({
  model: Modules.contact,
  action: 'fieldReferenceProtectedProbe',
  skipId: true,
  many: true,
  paginate: true,
  authenticated: true,
  filterLens,
  responseSchema: z.object({ id: z.string(), label: z.string().nullable() }),
});

describe('paginate & cursorPaginate — same-model field references ([@])', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let organization: Organization;
  let matching: Contact;
  let differing: Contact;
  let nullLabel: Contact;

  beforeEach(async () => {
    ({ entity: organization } = await createOrganization());

    ({ entity: matching } = await createContact({
      ownerModel: 'Organization',
      organizationId: organization.id,
      type: 'website',
      value: { url: 'https://match.example.com' },
    }));
    await db.contact.update({
      where: { id: matching.id },
      data: { label: matching.valueKey },
    });

    ({ entity: differing } = await createContact({
      ownerModel: 'Organization',
      organizationId: organization.id,
      label: 'different-from-valueKey',
      type: 'website',
      value: { url: 'https://diff.example.com' },
    }));

    ({ entity: nullLabel } = await createContact({
      ownerModel: 'Organization',
      organizationId: organization.id,
      label: null,
      type: 'website',
      value: { url: 'https://null.example.com' },
    }));

    const scopeWhere = { organizationId: organization.id };
    const offsetController = makeController(offsetRoute, async (c, respond) => {
      const { data, pagination } = await paginate(c, c.get('db').contact, { where: scopeWhere });
      return respond.ok(
        data.map(({ id, label }) => ({ id, label })),
        { pagination },
      );
    });
    const cursorController = makeController(cursorRoute, async (c, respond) => {
      const { data, pagination } = await cursorPaginate(c, c.get('db').contact, {
        where: scopeWhere,
        orderBy: { id: 'asc' },
      });
      return respond.ok(
        data.map(({ id, label }) => ({ id, label })),
        { pagination },
      );
    });

    const protectedController = makeController(protectedRoute, async (c, respond) => {
      const { data, pagination } = await paginate(c, c.get('db').contact, { where: scopeWhere });
      return respond.ok(
        data.map(({ id, label }) => ({ id, label })),
        { pagination },
      );
    });

    ({ fetch } = createTestApp({
      mount: [
        (app) => app.openapi(offsetRoute, offsetController),
        (app) => app.openapi(cursorRoute, cursorController),
        (app) => app.openapi(protectedRoute, protectedController),
      ],
    }));
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('filters equals and not via Prisma model.fields with Prisma 3VL NULL semantics', async () => {
    const equalsResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[label][equals][@]=valueKey'),
    );
    expect(equalsResponse.status).toBe(200);
    const equalsBody = await parseSuccessBody<{ id: string }[]>(equalsResponse);
    expect(equalsBody.data.map((row) => row.id)).toEqual([matching.id]);

    // Prisma SQL 3VL: nullLabel has label = NULL, so it matches neither equals nor not.
    const notResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[label][not][@]=valueKey'),
    );
    expect(notResponse.status).toBe(200);
    const notBody = await parseSuccessBody<{ id: string }[]>(notResponse);
    expect(notBody.data.map((row) => row.id)).toEqual([differing.id]);
    expect(notBody.data.map((row) => row.id)).not.toContain(nullLabel.id);
  });

  it('filters ordered DateTime comparison and 1-hop forward-FK unwrap on Postgres', async () => {
    await db.contact.update({
      where: { id: matching.id },
      data: { updatedAt: new Date(matching.createdAt.getTime() + 60_000) },
    });

    const greaterThanResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[updatedAt][gt][@]=createdAt'),
    );
    expect(greaterThanResponse.status).toBe(200);
    const greaterThanBody = await parseSuccessBody<{ id: string }[]>(greaterThanResponse);
    expect(greaterThanBody.data.map((row) => row.id)).toContain(matching.id);

    const foreignKeyResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[id][not][@]=organization.id'),
    );
    expect(foreignKeyResponse.status).toBe(200);
    const foreignKeyBody = await parseSuccessBody<{ id: string }[]>(foreignKeyResponse);
    expect(foreignKeyBody.data.map((row) => row.id).sort()).toEqual(
      [matching.id, differing.id, nullLabel.id].sort(),
    );
  });

  it('filters inside a nested relation hop (organization.updatedAt >= organization.createdAt)', async () => {
    const response = await fetch(
      get('/fieldReferenceProbe?searchFields[organization][updatedAt][gte][@]=createdAt'),
    );
    expect(response.status).toBe(200);
    const body = await parseSuccessBody<{ id: string }[]>(response);
    expect(body.data).toHaveLength(3);
  });

  it('cursorPaginate binds filterHash cleanly to field references and rejects cursor replay on a different target field', async () => {
    const page1Response = await fetch(
      get('/fieldReferenceCursorProbe?pageSize=1&searchFields[id][not][@]=organizationId'),
    );
    expect(page1Response.status).toBe(200);
    const page1 = await parseSuccessBody<{ id: string }[]>(page1Response);
    const nextCursor = (page1.pagination as unknown as { nextCursor: string | null }).nextCursor;
    expect(nextCursor).toBeTruthy();
    if (!nextCursor) throw new Error('expected nextCursor');

    const page2Response = await fetch(
      get(
        `/fieldReferenceCursorProbe?pageSize=2&cursor=${encodeURIComponent(nextCursor)}&searchFields[id][not][@]=organizationId`,
      ),
    );
    expect(page2Response.status).toBe(200);
    const page2 = await parseSuccessBody<{ id: string }[]>(page2Response);
    expect(page2.data).toHaveLength(2);
    expect([...page1.data, ...page2.data].map((row) => row.id).sort()).toEqual(
      [matching.id, differing.id, nullLabel.id].sort(),
    );

    const mismatchResponse = await fetch(
      get(
        `/fieldReferenceCursorProbe?pageSize=2&cursor=${encodeURIComponent(nextCursor)}&searchFields[id][not][@]=label`,
      ),
    );
    expect(mismatchResponse.status).toBe(400);
    expect((await parseErrorBody(mismatchResponse)).message).toContain(
      'Pagination cursor does not match the requested filter',
    );
  });

  it('returns HTTP 400 for cross-model paths, non-searchable fields, unsupported operators, unknown sibling keys, and malformed [@] tokens', async () => {
    const crossModelResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[label][equals][@]=organization.name'),
    );
    expect(crossModelResponse.status).toBe(400);
    expect((await parseErrorBody(crossModelResponse)).message).toContain('crosses out of Contact');

    const hiddenFieldResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[label][equals][@]=subtype'),
    );
    expect(hiddenFieldResponse.status).toBe(400);
    expect((await parseErrorBody(hiddenFieldResponse)).message).toContain(
      "Field 'subtype' is not searchable",
    );

    const patternOperatorResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[label][contains][@]=valueKey'),
    );
    expect(patternOperatorResponse.status).toBe(400);
    expect((await parseErrorBody(patternOperatorResponse)).message).toContain(
      'does not support field references',
    );

    const bogusSiblingResponse = await fetch(
      get(
        '/fieldReferenceProbe?searchFields[label][equals]=foo&searchFields[label][bogus][@]=valueKey',
      ),
    );
    expect(bogusSiblingResponse.status).toBe(400);
    expect((await parseErrorBody(bogusSiblingResponse)).message).toContain(
      "Operator 'bogus' is not valid",
    );

    const malformedTokenResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[label][equals][@]=bad%20value'),
    );
    expect(malformedTokenResponse.status).toBe(400);
    expect((await parseErrorBody(malformedTokenResponse)).message).toContain(
      "Field 'bad value' is not searchable",
    );

    const hiddenFieldMalformedResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[subtype][equals][@]=!'),
    );
    expect(hiddenFieldMalformedResponse.status).toBe(400);
    expect((await parseErrorBody(hiddenFieldMalformedResponse)).message).toContain(
      "Field 'subtype' is not searchable",
    );

    const mixedValidAndMalformedResponse = await fetch(
      get(
        '/fieldReferenceProbe?searchFields[label][equals]=foo&searchFields[label][not][@]=bad%20value',
      ),
    );
    expect(mixedValidAndMalformedResponse.status).toBe(400);
    expect((await parseErrorBody(mixedValidAndMalformedResponse)).message).toContain(
      "Field 'bad value' is not searchable",
    );

    const bareRootFieldReferenceResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[@]=valueKey'),
    );
    expect(bareRootFieldReferenceResponse.status).toBe(400);
    expect((await parseErrorBody(bareRootFieldReferenceResponse)).message).toContain(
      "Query parameter 'searchFields' must be an object of field filters",
    );
  });

  it('rejects raw [$field] segments and malformed sibling [:] / [$] markers with HTTP 400 instead of widening results', async () => {
    const rawDollarFieldResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[valueKey][equals][$field]=label'),
    );
    expect(rawDollarFieldResponse.status).toBe(400);
    expect((await parseErrorBody(rawDollarFieldResponse)).message).toContain("'$field'");

    const malformedSiblingSymbolResponse = await fetch(
      get('/fieldReferenceProbe?searchFields[label][contains]=a&searchFields[label][not][:]=maybe'),
    );
    expect(malformedSiblingSymbolResponse.status).toBe(400);
    expect((await parseErrorBody(malformedSiblingSymbolResponse)).message).toContain(
      "Invalid symbol value 'maybe'",
    );

    for (const malformedKey of [
      'searchFields[label][equals]x=a',
      'searchFields[label][equals=a',
      'searchFields[]=a',
      'searchFields[label][]=a',
    ]) {
      const response = await fetch(get(`/fieldReferenceProbe?${malformedKey}`));
      expect(response.status).toBe(400);
      expect((await parseErrorBody(response)).message).toContain('Invalid query parameter');
    }

    const unrelatedMalformedParamResponse = await fetch(
      get('/fieldReferenceProbe?unrelated[:]=bogus&searchFields[label][equals][@]=valueKey'),
    );
    expect(unrelatedMalformedParamResponse.status).toBe(200);
    const body = await parseSuccessBody<{ id: string }[]>(unrelatedMalformedParamResponse);
    expect(body.data.map((row) => row.id)).toEqual([matching.id]);
  });

  it('rejects malformed bracket queries post-auth (401 before 400) and leaves unrelated routes untouched', async () => {
    const unauthenticatedMalformedResponse = await fetch(
      get('/fieldReferenceProtectedProbe?searchFields[label][equals][@]=!'),
    );
    expect(unauthenticatedMalformedResponse.status).toBe(401);

    const unauthenticatedDollarFieldResponse = await fetch(
      get('/fieldReferenceProtectedProbe?searchFields[valueKey][equals][$field]=label'),
    );
    expect(unauthenticatedDollarFieldResponse.status).toBe(401);

    const unauthenticatedMalformedSymbolResponse = await fetch(
      get(
        '/fieldReferenceProtectedProbe?searchFields[label][contains]=a&searchFields[label][not][:]=maybe',
      ),
    );
    expect(unauthenticatedMalformedSymbolResponse.status).toBe(401);

    const unauthenticatedMalformedKeyResponse = await fetch(
      get('/fieldReferenceProtectedProbe?searchFields[label][equals]x=a'),
    );
    expect(unauthenticatedMalformedKeyResponse.status).toBe(401);

    const unrelatedResponse = await fetch(get('/health?foo[$field]=bar&baz[@]=!'));
    expect(unrelatedResponse.status).toBe(200);
  });
});
