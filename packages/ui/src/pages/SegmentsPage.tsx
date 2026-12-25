/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type {
  MeReadManySegmentMembershipsResponse,
  MeReadManySegmentsResponse,
  OrganizationReadManySegmentMembershipsResponse,
  OrganizationReadManySegmentsResponse,
  SpaceReadManySegmentMembershipsResponse,
  SpaceReadManySegmentsResponse,
} from '@template/sdk';
import { Page, Skeleton, SkeletonText, Table } from '@template/ui/components';
import { usePaginatedQuery } from '@template/ui/hooks';
import { segmentContextQueries } from '@template/ui/lib/segmentContextQueries';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

type OwnedSegment =
  | MeReadManySegmentsResponse['data'][number]
  | OrganizationReadManySegmentsResponse['data'][number]
  | SpaceReadManySegmentsResponse['data'][number];

type Membership =
  | MeReadManySegmentMembershipsResponse['data'][number]
  | OrganizationReadManySegmentMembershipsResponse['data'][number]
  | SpaceReadManySegmentMembershipsResponse['data'][number];

const formatDate = (value: string) => new Date(value).toLocaleDateString();

const ownedColumns = [
  {
    key: 'name',
    label: 'Name',
    skeleton: <SkeletonText width="10rem" />,
    render: (segment: OwnedSegment) => <span className="font-medium">{segment.name}</span>,
  },
  {
    key: 'type',
    label: 'Type',
    skeleton: <SkeletonText width="5rem" />,
    render: (segment: OwnedSegment) => <span className="capitalize">{segment.type}</span>,
  },
  {
    key: 'ruleIssues',
    label: 'Status',
    skeleton: <SkeletonText width="5rem" />,
    render: (segment: OwnedSegment) =>
      segment.ruleIssues.length ? (
        <span
          className="text-destructive"
          title={segment.ruleIssues.map((issue) => issue.detail).join('\n')}
        >
          Degraded: {segment.ruleIssues.map((issue) => issue.kind).join(', ')}
        </span>
      ) : (
        <span className="text-muted-foreground">Active</span>
      ),
  },
  {
    key: 'createdAt',
    label: 'Created',
    skeleton: <SkeletonText width="5.5rem" />,
    render: (segment: OwnedSegment) => (
      <span className="text-muted-foreground">{formatDate(segment.createdAt)}</span>
    ),
  },
];

const membershipColumns = [
  {
    key: 'segment',
    label: 'Segment',
    skeleton: <SkeletonText width="10rem" />,
    render: (membership: Membership) => (
      <span className="font-medium">{membership.segment.name}</span>
    ),
  },
  {
    key: 'owner',
    label: 'Owner',
    skeleton: <SkeletonText width="6rem" />,
    render: (membership: Membership) => (
      <span className="capitalize">{membership.segment.ownerModel}</span>
    ),
  },
  {
    key: 'createdAt',
    label: 'Since',
    skeleton: <SkeletonText width="5.5rem" />,
    render: (membership: Membership) => (
      <span className="text-muted-foreground">{formatDate(membership.createdAt)}</span>
    ),
  },
];

export const SegmentsPage = ({ view }: { view: 'owned' | 'memberships' }) => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const segmentQueries = segmentContextQueries(context);
  const paginatedOwnedSegments = usePaginatedQuery(segmentQueries.owned);
  const paginatedMemberships = usePaginatedQuery(segmentQueries.memberships);

  return (
    <Page
      title={view === 'owned' ? 'Segments you own' : 'Segments you belong to'}
      description={
        view === 'owned'
          ? 'Named sets of your customers, computed once or continuously'
          : 'Where a provider has placed you as their customer'
      }
    >
      {view === 'owned' ? (
        <Skeleton query={paginatedOwnedSegments.query}>
          {(segments) => (
            <Table
              columns={ownedColumns}
              data={segments?.data}
              keyExtractor={(segment) => segment.id}
              pagination={paginatedOwnedSegments.pagination}
              emptyMessage="No segments yet"
              empty={{
                icon: 'lucide:filter',
                description:
                  'Segments you define will be listed here along with their rule status.',
              }}
            />
          )}
        </Skeleton>
      ) : (
        <Skeleton query={paginatedMemberships.query}>
          {(memberships) => (
            <Table
              columns={membershipColumns}
              data={memberships?.data}
              keyExtractor={(membership) => membership.id}
              pagination={paginatedMemberships.pagination}
              emptyMessage="Not a member of any segment"
              empty={{
                icon: 'lucide:users-round',
                description:
                  'When a provider adds you to one of their segments, it will show up here.',
              }}
            />
          )}
        </Skeleton>
      )}
    </Page>
  );
};
