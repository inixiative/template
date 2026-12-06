import { describe, expect, it } from 'bun:test';
import { integrationFamilySchema } from '@inixiative/integrations/contracts';
import { IntegrationFamilyKey } from '@template/db/generated/client/enums';

describe('IntegrationFamilyKey', () => {
  it("mirrors the catalog's integration families", () => {
    expect(Object.values(IntegrationFamilyKey).sort()).toEqual(
      [...integrationFamilySchema.options].sort(),
    );
  });
});
