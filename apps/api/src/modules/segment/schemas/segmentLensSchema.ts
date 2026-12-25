/**
 * @atlas
 * @kind schema
 * @partOf feature:segment
 * @uses primitive:routeTemplates
 */
import { ruleLensSchema } from '#/lib/jsonSchema/ruleLensSchema';

export const segmentLensResponseSchema = ruleLensSchema.openapi('SegmentLens');
