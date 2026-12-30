/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:sdk
 */

import type { InquiryItem, PaginateResponse } from '@template/sdk';
import { Badge, ListFilters, Page, Skeleton, SkeletonText, Table } from '@template/ui/components';
import {
  InquirySourceControls,
  InquirySourceControlsSkeleton,
  InquiryStatusBadge,
  InquiryTargetControls,
  InquiryTargetControlsSkeleton,
} from '@template/ui/components/inquiries';
import { Checkbox } from '@template/ui/components/primitives/Checkbox';
import { usePaginatedData } from '@template/ui/hooks';
import type { QuerySlot } from '@template/ui/lib/apiQueryOptions';
import { formatLocalDate } from '@template/ui/lib/formatLocalDate';
import {
  receivedInquiryContextQueries,
  sentInquiryContextQueries,
} from '@template/ui/lib/inquiries/contextQueries';
import { inquiryPartyDisplayName } from '@template/ui/lib/inquiries/inquiryPartyDisplayName';
import { inquiryTypeComponentsFor } from '@template/ui/lib/inquiries/inquiryTypeComponentsFor';
import {
  INQUIRY_TYPE_LABELS,
  type InquiryFilters,
  inquiryFilterFields,
  inquiryFiltersToSearchFields,
} from '@template/ui/lib/inquiries/queryKeys';
import { listHashOf } from '@template/ui/lib/listHashOf';
import { useAppStore } from '@template/ui/store';
import { isEmptyObject } from 'es-toolkit';
import { useMemo } from 'react';

type Row = InquiryItem;

type InquiryListSlot = QuerySlot<{ data: Row[]; pagination?: PaginateResponse }>;

type InquiriesPageProps = {
  direction: 'sent' | 'received';
  filters?: InquiryFilters;
  title?: string;
  emptyMessage?: string;
};

type InquiriesListProps = {
  listSlot: InquiryListSlot;
  direction: 'sent' | 'received';
  filters?: InquiryFilters;
  emptyMessage?: string;
};

const InquiriesList = ({ listSlot, direction, filters, emptyMessage }: InquiriesListProps) => {
  const paginatedInquiries = usePaginatedData(listSlot);
  const singleType = filters?.types?.length === 1 ? filters.types[0] : undefined;

  const columns = [
    {
      key: 'summary',
      label: direction === 'sent' ? 'To' : 'From',
      render: (inq: Row) => {
        if (direction === 'sent') {
          const entry = inquiryTypeComponentsFor(inq.type);
          const Summary = entry?.source?.summary;
          if (Summary) return <Summary inquiry={inq as InquiryItem} />;
        } else {
          const entry = inquiryTypeComponentsFor(inq.type);
          const Summary = entry?.target?.summary;
          if (Summary) return <Summary inquiry={inq as InquiryItem} />;
        }
        return inquiryPartyDisplayName(inq, direction === 'sent' ? 'target' : 'source');
      },
      skeleton: <SkeletonText width="12rem" />,
    },
    ...(singleType
      ? []
      : [
          {
            key: 'type',
            label: 'Type',
            render: (inq: Row) => INQUIRY_TYPE_LABELS[inq.type] ?? inq.type,
            skeleton: <SkeletonText width="10rem" />,
          },
        ]),
    {
      key: 'status',
      label: 'Status',
      render: (inq: Row) => <InquiryStatusBadge inquiry={inq} />,
      skeleton: <Badge tone="muted">pending</Badge>,
    },
    {
      key: 'sentAt',
      label: 'Sent',
      render: (inq: Row) => (inq.sentAt ? formatLocalDate(inq.sentAt) : '—'),
      skeleton: <SkeletonText width="5.5rem" />,
    },
    {
      key: 'expiresAt',
      label: 'Expires',
      render: (inq: Row) => (inq.expiresAt ? formatLocalDate(inq.expiresAt) : '—'),
      skeleton: <SkeletonText width="5.5rem" />,
    },
    {
      key: 'actions',
      label: '',
      skeleton:
        direction === 'sent' ? (
          <InquirySourceControlsSkeleton />
        ) : (
          <InquiryTargetControlsSkeleton />
        ),
      render: (inq: Row) =>
        direction === 'sent' ? (
          <InquirySourceControls inquiry={inq as InquiryItem} />
        ) : (
          <InquiryTargetControls inquiry={inq as InquiryItem} />
        ),
    },
  ];

  const defaultEmptyMessage = `No ${direction} inquiries`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <ListFilters
          className="flex-1"
          list={paginatedInquiries}
          searchLabel="Search inquiries"
          searchPlaceholder="Search inquiries…"
          filters={inquiryFilterFields(filters)}
        />
        {filters?.includeExpired === undefined && (
          <Checkbox
            labelClassName="flex items-center gap-2 text-sm cursor-pointer select-none"
            checked={Boolean(paginatedInquiries.filters.expiresAt)}
            onChange={(event) =>
              paginatedInquiries.setFilter(
                'expiresAt',
                event.target.checked ? { operator: 'gte', value: new Date().toISOString() } : null,
              )
            }
          >
            Hide expired
          </Checkbox>
        )}
      </div>
      <Skeleton query={paginatedInquiries.query}>
        {(inquiries) => (
          <Table
            columns={columns}
            data={inquiries?.data}
            keyExtractor={(inq) => inq.id}
            pagination={paginatedInquiries.pagination}
            emptyMessage={
              paginatedInquiries.hasFilters
                ? 'No inquiries match'
                : (emptyMessage ?? defaultEmptyMessage)
            }
            empty={{
              icon: direction === 'sent' ? 'lucide:send' : 'lucide:inbox',
              description:
                direction === 'sent'
                  ? 'Requests you send will be tracked here until they are resolved.'
                  : 'Requests addressed to you will appear here for review.',
            }}
          />
        )}
      </Skeleton>
    </div>
  );
};

export const InquiriesPage = ({ direction, filters, title, emptyMessage }: InquiriesPageProps) => {
  const context = useAppStore((state) => state.tenant.context);

  const expiredCutoff = useMemo(
    () => (filters?.includeExpired === false ? new Date() : undefined),
    [filters?.includeExpired],
  );
  const searchFields = inquiryFiltersToSearchFields(filters ?? {}, expiredCutoff);
  const queryParams = isEmptyObject(searchFields) ? undefined : { query: { searchFields } };

  const contextQueries =
    direction === 'sent' ? sentInquiryContextQueries : receivedInquiryContextQueries;
  const listSlot = contextQueries(context, queryParams) as InquiryListSlot;

  const singleType = filters?.types?.length === 1 ? filters.types[0] : undefined;
  const registryLabel = singleType ? inquiryTypeComponentsFor(singleType)?.label : undefined;
  const pageTitle =
    title ?? registryLabel ?? (direction === 'sent' ? 'Sent inquiries' : 'Received inquiries');

  return (
    <Page
      title={pageTitle}
      description={
        direction === 'sent'
          ? 'Requests you have sent and where each one stands.'
          : 'Requests sent to you that may need your response.'
      }
    >
      <InquiriesList
        key={listHashOf(listSlot.queryKey)}
        listSlot={listSlot}
        direction={direction}
        filters={filters}
        emptyMessage={emptyMessage}
      />
    </Page>
  );
};
