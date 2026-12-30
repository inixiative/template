/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui
 */
import {
  Badge,
  type BadgeTone,
  Input,
  Select,
  SkeletonText,
  Table,
} from '@template/ui/components/primitives';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { usePaginatedData } from '@template/ui/hooks';
import { useDebouncedCallback } from '@template/ui/hooks/useDebounce';
import type {
  CommunicationLogQueries,
  ListedCommunicationLog,
} from '@template/ui/lib/email/communicationLogQueries';
import { formatEnumLabel } from '@template/ui/lib/enumOptions';
import {
  enumFilterSelectOptions,
  sourceFilterSelectOptions,
} from '@template/ui/lib/listFilterOptions';
import { queryCapabilitiesFromOpenApi } from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import { useMemo, useState } from 'react';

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

export type CommunicationLogTableProps = {
  queries: CommunicationLogQueries;
};

export const CommunicationLogTable = ({ queries }: CommunicationLogTableProps) => {
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState('');
  const [templateSlug, setTemplateSlug] = useState('');
  const [componentSlug, setComponentSlug] = useState('');

  const capabilities = useMemo(
    () => queryCapabilitiesFromOpenApi(queries.operationId),
    [queries.operationId],
  );
  const channelFilterOptions = useMemo(
    () => enumFilterSelectOptions(capabilities, 'channel', 'All channels'),
    [capabilities],
  );
  const statusFilterOptions = useMemo(
    () => enumFilterSelectOptions(capabilities, 'status', 'All statuses'),
    [capabilities],
  );

  const { query, pagination, search, setSearch, setFilter } = usePaginatedData(queries.list, {
    config: capabilities,
  });
  const searchFor = useDebouncedCallback(setSearch);

  const handleChannelChange = (next: string) => {
    setChannel(next);
    setFilter('channel', next ? { operator: 'equals', value: next } : null);
  };

  const handleStatusChange = (next: string) => {
    setStatus(next);
    setFilter('status', next ? { operator: 'equals', value: next } : null);
  };

  const handleTemplateChange = (next: string) => {
    setTemplateSlug(next);
    setFilter('emailTemplate.slug', next ? { operator: 'equals', value: next } : null);
  };

  const handleComponentChange = (next: string) => {
    setComponentSlug(next);
    setFilter(
      'componentVersions.some.emailComponent.slug',
      next ? { operator: 'equals', value: next } : null,
    );
  };

  const hasFilters = Boolean(search || channel || status || templateSlug || componentSlug);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Input
          aria-label="Search communications"
          placeholder="Search by address, template, send key or error…"
          defaultValue={search}
          onChange={(event) => searchFor(event.target.value)}
        />
        <Select
          aria-label="Filter by channel"
          options={channelFilterOptions}
          value={channel}
          onChange={handleChannelChange}
        />
        <Select
          aria-label="Filter by status"
          options={statusFilterOptions}
          value={status}
          onChange={handleStatusChange}
        />
        <Skeleton query={{ ...queries.filterSources, staleTime: Number.POSITIVE_INFINITY }}>
          {(sources) => (
            <>
              <Select
                aria-label="Filter by template"
                disabled={!sources}
                options={sourceFilterSelectOptions(
                  sources?.data.sources,
                  'emailTemplate.slug',
                  'All templates',
                )}
                value={templateSlug}
                onChange={handleTemplateChange}
              />
              <Select
                aria-label="Filter by component"
                disabled={!sources}
                options={sourceFilterSelectOptions(
                  sources?.data.sources,
                  'componentVersions.emailComponent.slug',
                  'All components',
                )}
                value={componentSlug}
                onChange={handleComponentChange}
              />
            </>
          )}
        </Skeleton>
      </div>
      <Skeleton query={query}>
        {(communicationLogs) => (
          <Table
            columns={communicationLogColumns}
            data={communicationLogs?.data}
            keyExtractor={({ id }) => id}
            pagination={pagination}
            emptyMessage={hasFilters ? 'No messages match' : 'No messages yet'}
            empty={{ icon: 'lucide:mail' }}
          />
        )}
      </Skeleton>
    </div>
  );
};
