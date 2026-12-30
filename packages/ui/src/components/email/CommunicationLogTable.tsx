/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui
 */
import {
  Badge,
  type BadgeTone,
  ListFilters,
  SkeletonText,
  Table,
} from '@template/ui/components/primitives';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { usePaginatedData } from '@template/ui/hooks';
import type {
  CommunicationLogQueries,
  ListedCommunicationLog,
} from '@template/ui/lib/email/communicationLogQueries';
import { formatEnumLabel } from '@template/ui/lib/enumOptions';
import type { ListFilterField } from '@template/ui/lib/listFilterOptions';

const communicationLogStatusTones: Record<ListedCommunicationLog['status'], BadgeTone> = {
  queued: 'muted',
  sending: 'muted',
  sent: 'success',
  suppressed: 'warning',
  failed: 'destructive',
  undeliverable: 'destructive',
};

const communicationLogColumns = [
  {
    key: 'createdAt',
    label: 'Created',
    skeleton: <SkeletonText width="9rem" />,
    render: ({ createdAt }: ListedCommunicationLog) => new Date(createdAt).toLocaleString(),
  },
  {
    key: 'channel',
    label: 'Channel',
    skeleton: <Badge tone="muted">Email</Badge>,
    render: ({ channel }: ListedCommunicationLog) => (
      <Badge tone="muted">{formatEnumLabel(channel)}</Badge>
    ),
  },
  {
    key: 'address',
    label: 'Address',
    skeleton: <SkeletonText width="10rem" />,
  },
  {
    key: 'sendKey',
    label: 'Send key',
    skeleton: <SkeletonText width="14rem" />,
    render: ({ sendKey }: ListedCommunicationLog) => (
      <code className="text-xs break-all">{sendKey}</code>
    ),
  },
  {
    key: 'status',
    label: 'Status',
    skeleton: <Badge tone="muted">Sent</Badge>,
    render: ({ status }: ListedCommunicationLog) => (
      <Badge tone={communicationLogStatusTones[status]}>{formatEnumLabel(status)}</Badge>
    ),
  },
  {
    key: 'reasonCode',
    label: 'Reason',
    skeleton: <SkeletonText width="6rem" />,
    render: ({ reasonCode }: ListedCommunicationLog) =>
      reasonCode ? formatEnumLabel(reasonCode) : '—',
  },
  {
    key: 'error',
    label: 'Error',
    skeleton: <SkeletonText width="10rem" />,
    render: ({ error }: ListedCommunicationLog) => error ?? '—',
  },
];

const communicationLogFilterFields: readonly ListFilterField[] = [
  { field: 'channel', label: 'Filter by channel', allLabel: 'All channels' },
  { field: 'status', label: 'Filter by status', allLabel: 'All statuses' },
  { field: 'emailTemplate.slug', label: 'Filter by template', allLabel: 'All templates' },
  {
    field: 'componentVersions.some.emailComponent.slug',
    label: 'Filter by component',
    allLabel: 'All components',
  },
];

export type CommunicationLogTableProps = {
  queries: CommunicationLogQueries;
};

export const CommunicationLogTable = ({ queries }: CommunicationLogTableProps) => {
  const list = usePaginatedData(queries.list);

  return (
    <div className="space-y-4">
      <ListFilters
        list={list}
        sourceValues={queries.sourceValues}
        searchLabel="Search communications"
        searchPlaceholder="Search by address, template, send key or error…"
        filters={communicationLogFilterFields}
      />
      <Skeleton query={list.query}>
        {(communicationLogs) => (
          <Table
            columns={communicationLogColumns}
            data={communicationLogs?.data}
            keyExtractor={({ id }) => id}
            pagination={list.pagination}
            emptyMessage={list.hasFilters ? 'No messages match' : 'No messages yet'}
            empty={{ icon: 'lucide:mail' }}
          />
        )}
      </Skeleton>
    </div>
  );
};
