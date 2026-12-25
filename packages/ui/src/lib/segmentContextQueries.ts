/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import {
  meLensSegment,
  meLensSegmentQueryKey,
  meReadManySegmentMemberships,
  meReadManySegmentMembershipsQueryKey,
  meReadManySegments,
  meReadManySegmentsQueryKey,
  organizationLensSegment,
  organizationLensSegmentQueryKey,
  organizationReadManySegmentMemberships,
  organizationReadManySegmentMembershipsQueryKey,
  organizationReadManySegments,
  organizationReadManySegmentsQueryKey,
  spaceLensSegment,
  spaceLensSegmentQueryKey,
  spaceReadManySegmentMemberships,
  spaceReadManySegmentMembershipsQueryKey,
  spaceReadManySegments,
  spaceReadManySegmentsQueryKey,
} from '@template/sdk';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { makeContextQueries, query } from '@template/ui/lib/makeContextQueries';

export const segmentContextQueries = makeContextQueries()({
  user: () => ({
    owned: query({
      queryKey: meReadManySegmentsQueryKey(),
      queryFn: apiQuery((opts: Parameters<typeof meReadManySegments>[0]) =>
        meReadManySegments(opts),
      ),
    }),
    memberships: query({
      queryKey: meReadManySegmentMembershipsQueryKey(),
      queryFn: apiQuery((opts: Parameters<typeof meReadManySegmentMemberships>[0]) =>
        meReadManySegmentMemberships(opts),
      ),
    }),
    lens: query({
      queryKey: meLensSegmentQueryKey(),
      queryFn: apiQuery((opts: Parameters<typeof meLensSegment>[0]) => meLensSegment(opts)),
    }),
  }),
  organization: ({ organization }) => ({
    owned: query({
      queryKey: organizationReadManySegmentsQueryKey({ path: { id: organization.id } }),
      queryFn: apiQuery((opts: Parameters<typeof organizationReadManySegments>[0]) =>
        organizationReadManySegments({ ...opts, path: { id: organization.id } }),
      ),
    }),
    memberships: query({
      queryKey: organizationReadManySegmentMembershipsQueryKey({ path: { id: organization.id } }),
      queryFn: apiQuery((opts: Parameters<typeof organizationReadManySegmentMemberships>[0]) =>
        organizationReadManySegmentMemberships({ ...opts, path: { id: organization.id } }),
      ),
    }),
    lens: query({
      queryKey: organizationLensSegmentQueryKey({ path: { id: organization.id } }),
      queryFn: apiQuery((opts: Parameters<typeof organizationLensSegment>[0]) =>
        organizationLensSegment({ ...opts, path: { id: organization.id } }),
      ),
    }),
  }),
  space: ({ space }) => ({
    owned: query({
      queryKey: spaceReadManySegmentsQueryKey({ path: { id: space.id } }),
      queryFn: apiQuery((opts: Parameters<typeof spaceReadManySegments>[0]) =>
        spaceReadManySegments({ ...opts, path: { id: space.id } }),
      ),
    }),
    memberships: query({
      queryKey: spaceReadManySegmentMembershipsQueryKey({ path: { id: space.id } }),
      queryFn: apiQuery((opts: Parameters<typeof spaceReadManySegmentMemberships>[0]) =>
        spaceReadManySegmentMemberships({ ...opts, path: { id: space.id } }),
      ),
    }),
    lens: query({
      queryKey: spaceLensSegmentQueryKey({ path: { id: space.id } }),
      queryFn: apiQuery((opts: Parameters<typeof spaceLensSegment>[0]) =>
        spaceLensSegment({ ...opts, path: { id: space.id } }),
      ),
    }),
  }),
});
