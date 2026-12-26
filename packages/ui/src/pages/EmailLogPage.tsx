/**
 * @atlas
 * @kind page
 * @partOf primitive:ui, feature:email
 * @uses primitive:sdk
 */

import { CommunicationStatus } from '@template/db/generated/client/enums';
import {
  type AdminCommunicationLogReadManyResponses,
  adminCommunicationLogReadMany,
  adminCommunicationLogReadManyQueryKey,
} from '@template/sdk';
import {
  Badge,
  type BadgeTone,
  Input,
  Page,
  Select,
  Skeleton,
  SkeletonText,
  Table,
} from '@template/ui/components';
import { usePaginatedData } from '@template/ui/hooks';
import { useDebouncedCallback } from '@template/ui/hooks/useDebounce';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { dateDisplay } from '@template/ui/lib/dateDisplay';
import { enumToSelectOptions, formatEnumLabel } from '@template/ui/lib/enumOptions';
import { queryCapabilitiesFromOpenApi } from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import { useState } from 'react';

type ListedCommunicationLog = AdminCommunicationLogReadManyResponses[200]['data'][number];

const communicationLogStatusTones: Record<CommunicationStatus, BadgeTone> = {
  queued: 'muted',
  sending: 'muted',
  sent: 'success',
  suppressed: 'warning',
  failed: 'destructive',
  undeliverable: 'destructive',
};

const statusFilterOptions = [
  { value: '' as const, label: 'All statuses' },
  ...enumToSelectOptions<CommunicationStatus>(CommunicationStatus),
];

const communicationLogColumns = [
  {
    key: 'createdAt',
    label: 'Created',
    skeleton: <SkeletonText width="9rem" />,
    render: ({ createdAt }: ListedCommunicationLog) => dateDisplay.timestamp(createdAt),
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

export const EmailLogPage = () => {
  const [status, setStatus] = useState<CommunicationStatus | ''>('');
  const { query, pagination, search, setSearch } = usePaginatedData(
    {
      queryKey: adminCommunicationLogReadManyQueryKey(
        status ? { query: { searchFields: { status } } } : undefined,
      ),
      queryFn: apiQuery(adminCommunicationLogReadMany<true>),
    },
    { config: queryCapabilitiesFromOpenApi('adminCommunicationLogReadMany') },
  );
  const searchFor = useDebouncedCallback(setSearch);

  return (
    <Page
      title="Email log"
      description="Every email across the platform, newest first, with its status and any error."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          aria-label="Search emails"
          placeholder="Search by address, send key or error…"
          defaultValue={search}
          onChange={(event) => searchFor(event.target.value)}
        />
        <Select
          aria-label="Filter by status"
          options={statusFilterOptions}
          value={status}
          onChange={setStatus}
        />
      </div>
      <Skeleton query={query}>
        {(communicationLogs) => (
          <Table
            columns={communicationLogColumns}
            data={communicationLogs?.data}
            keyExtractor={({ id }) => id}
            pagination={pagination}
            emptyMessage={search || status ? 'No emails match' : 'No emails yet'}
            empty={{ icon: 'lucide:mail' }}
          />
        )}
      </Skeleton>
    </Page>
  );
};
