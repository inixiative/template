/**
 * @atlas
 * @kind barrel
 * @partOf primitive:sdk
 */

// Hand-written batch helpers: one batch request seeding each query's own cache entry.
export * from './batch';
// Generated SDK surface (regenerated into src/generated on every `generate:sdk`; git-ignored).
export * from './generated';
export * from './generated/@tanstack/react-query.gen';
export { client } from './generated/client.gen';

// Hand-written, endpoint-derived filter lenses (committed).
export * from './lenses';
