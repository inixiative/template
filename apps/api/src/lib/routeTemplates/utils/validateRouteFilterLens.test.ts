import { describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import type { LensNarrowing, ModelNarrowing } from '@inixiative/json-rules';
import { idLabelledByName, lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { resolveRouteArgs } from '#/lib/routeTemplates/utils/resolveRouteArgs';
import { validateRouteFilterLens } from '#/lib/routeTemplates/utils/validateRouteFilterLens';
import { Modules } from '#/modules/modules';

const integrationLens = (root?: ModelNarrowing): LensNarrowing => ({
  parent: lensFor('Integration'),
  root,
});

const validate = (filterLens?: LensNarrowing) => () =>
  validateRouteFilterLens(
    resolveRouteArgs('read', { model: Modules.integration, many: true, filterLens }),
  );

describe('validateRouteFilterLens', () => {
  it('passes a route with no lens, a bare lens and a relation labelled by name', () => {
    expect(validate()).not.toThrow();
    expect(validate(integrationLens())).not.toThrow();
    expect(
      validate(
        integrationLens({ picks: ['id'], relations: { integrationFamily: idLabelledByName } }),
      ),
    ).not.toThrow();
  });

  it('refuses a foreign key picked on the row, on a relation, in a layer above or as a model default', () => {
    const refusal = (column: string) => `filterLens picks the foreign key ${column}`;
    expect(validate(integrationLens({ picks: ['name', 'integrationFamilyId'] }))).toThrow(
      refusal('Integration.integrationFamilyId'),
    );
    expect(
      validate(
        integrationLens({ relations: { integrationFamily: { picks: ['organizationId'] } } }),
      ),
    ).toThrow(refusal('IntegrationFamily.organizationId'));
    expect(validate({ parent: integrationLens({ picks: ['name', 'spaceId'] }), root: {} })).toThrow(
      refusal('Integration.spaceId'),
    );
    expect(
      validate({
        parent: lensFor('Integration'),
        mapDefaults: { prisma: { models: { Integration: { picks: ['name', 'spaceId'] } } } },
      }),
    ).toThrow(refusal('Integration.spaceId'));
  });

  it('refuses an id column that names a row of several models', () => {
    expect(validate({ parent: lensFor('Inquiry'), root: { picks: ['type', 'sourceId'] } })).toThrow(
      'picks the foreign key Inquiry.sourceId',
    );
  });

  it('passes a layer that hides a column or a relation its parent shows', () => {
    const parent = integrationLens({
      picks: ['name', 'provider'],
      relations: { integrationFamily: idLabelledByName },
    });
    expect(validate({ parent, root: { picks: ['name'] } })).not.toThrow();
    expect(validate({ parent, root: { omits: ['provider', 'integrationFamily'] } })).not.toThrow();
  });

  it("refuses a related row's id with no source, whether picked or shown by default", () => {
    const refusal = 'filterLens shows Integration.integrationFamily.id without a source';
    expect(
      validate(integrationLens({ relations: { integrationFamily: { picks: ['id', 'name'] } } })),
    ).toThrow(refusal);
    expect(validate(integrationLens({ relations: { integrationFamily: {} } }))).toThrow(refusal);
  });

  it('passes a relation that hides its id, or sources it with no label', () => {
    expect(
      validate(integrationLens({ relations: { integrationFamily: { picks: ['name'] } } })),
    ).not.toThrow();
    expect(
      validate(
        integrationLens({
          relations: { integrationFamily: { picks: ['id'], sources: { id: true } } },
        }),
      ),
    ).not.toThrow();
  });

  it('runs while a route is built', () => {
    expect(() =>
      readRoute({
        model: Modules.integration,
        many: true,
        paginate: true,
        permission: 'read',
        filterLens: integrationLens({ picks: ['spaceId'] }),
        responseSchema: z.object({ id: z.string() }),
      }),
    ).toThrow('picks the foreign key Integration.spaceId');
  });
});
