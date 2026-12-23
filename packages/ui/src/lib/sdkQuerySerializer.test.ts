import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Regression: admin readMany pages can send nested filters like
//   query: { searchFields: { targetModel: { in: ['admin'] } } }
// hey-api's default URL serializer can't handle deeply-nested arrays/objects
// — it throws "Deeply-nested arrays/objects aren't supported. Provide your
// own querySerializer()". The fix lives in apps/api buildRequest.ts: admin
// routes always expose the searchFields query schema, which makes openapi-ts
// emit a per-call `querySerializer` that bracket-encodes nested filters.
//
// This test asserts the generated SDK file actually contains that config
// for an admin readMany with no filter lens. If buildRequest's admin-side gating
// gets reverted, openapi-ts will drop the querySerializer and the client
// will crash again at request time — this guard catches it at test time.

const SDK_PATH = resolve(__dirname, '../../../sdk/src/generated/sdk.gen.ts');

const QUERY_SERIALIZER_LITERAL =
  "querySerializer: { parameters: { searchFields: { object: { style: 'form' } } } }";

describe('admin readMany SDK querySerializer', () => {
  it('adminCronJobReadMany, a route with no filter lens, declares the bracket-style searchFields querySerializer', () => {
    const match = readFileSync(SDK_PATH, 'utf8').match(
      /export const adminCronJobReadMany = [\s\S]+?\.\.\.options/m,
    );

    expect(match).not.toBeNull();
    expect(match?.[0]).toContain(QUERY_SERIALIZER_LITERAL);
  });
});
