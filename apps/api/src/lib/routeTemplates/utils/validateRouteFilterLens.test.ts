import { describe, expect, it } from 'bun:test';
import type { LensNarrowing, ModelNarrowing } from '@inixiative/json-rules';
import { lensFor, pickedByName } from '@template/db/lens';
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
  it('passes a route with no lens, a bare lens and a relation picked by name', () => {
    expect(validate()).not.toThrow();
    expect(validate(integrationLens())).not.toThrow();
    expect(
      validate(integrationLens({ picks: ['id'], relations: { integrationFamily: pickedByName } })),
    ).not.toThrow();
  });

  it('refuses a foreign key picked on the row, on a relation or in a layer above', () => {
    expect(validate(integrationLens({ picks: ['name', 'integrationFamilyId'] }))).toThrow(
      "filterLens picks the foreign key 'integrationFamilyId'",
    );
    expect(
      validate(
        integrationLens({ relations: { integrationFamily: { picks: ['organizationId'] } } }),
      ),
    ).toThrow("filterLens picks the foreign key 'integrationFamily.organizationId'");
    expect(validate({ parent: integrationLens({ picks: ['name', 'spaceId'] }), root: {} })).toThrow(
      "filterLens picks the foreign key 'spaceId'",
    );
  });

  it("refuses a related row's id with no source, whether picked or shown by default", () => {
    const refusal = "'Integration.integrationFamily.id' without a source";
    expect(
      validate(integrationLens({ relations: { integrationFamily: { picks: ['id', 'name'] } } })),
    ).toThrow(refusal);
    expect(validate(integrationLens({ relations: { integrationFamily: {} } }))).toThrow(refusal);
  });

  it('passes a relation that hides its id, or whose model has no name', () => {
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
});
