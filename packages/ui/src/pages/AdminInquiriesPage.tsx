/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:sdk
 */

import { type AdminInquiryReadManyResponses, type InquiryItem, sdk } from '@template/sdk';
import {
  Badge,
  ListFilters,
  Page,
  Skeleton,
  SkeletonSized,
  SkeletonText,
  Table,
} from '@template/ui/components';
import {
  InquirySourceControls,
  InquirySourceControlsSkeleton,
  InquiryStatusBadge,
  InquiryTargetControls,
  InquiryTargetControlsSkeleton,
} from '@template/ui/components/inquiries';
import { usePaginatedData } from '@template/ui/hooks';
import { apiQueryOptions, type QuerySlot } from '@template/ui/lib/apiQueryOptions';
import { formatLocalDate } from '@template/ui/lib/formatLocalDate';
import { inquiryPartyDisplayName } from '@template/ui/lib/inquiries/inquiryPartyDisplayName';
import { inquiryQuery } from '@template/ui/lib/inquiries/inquiryQuery';
import { inquiryTypeComponentsFor } from '@template/ui/lib/inquiries/inquiryTypeComponentsFor';
import {
  INQUIRY_TYPE_LABELS,
  type InquiryFilters,
  inquiryFilterFields,
  inquiryFiltersToSearchFields,
} from '@template/ui/lib/inquiries/queryKeys';
import { listHashOf } from '@template/ui/lib/listHashOf';
import { isEmptyObject } from 'es-toolkit';
import type * as React from 'react';
import { useMemo } from 'react';

type Inquiry = AdminInquiryReadManyResponses[200]['data'][number];
type AdminInquiryListSlot = QuerySlot<AdminInquiryReadManyResponses[200]>;

type AdminInquiriesPageProps = {
  view: 'platform' | 'all';
  filters?: InquiryFilters;
};

type AdminInquiriesListProps = {
  listSlot: AdminInquiryListSlot;
  view: 'platform' | 'all';
  filters?: InquiryFilters;
};

const AdminInquiriesList = ({ listSlot, view, filters }: AdminInquiriesListProps) => {
  const paginatedInquiries = usePaginatedData(listSlot);

  return (
    <div className="space-y-4">
      <ListFilters
        list={paginatedInquiries}
        searchLabel="Search inquiries"
        searchPlaceholder="Search inquiries…"
        filters={inquiryFilterFields(filters)}
      />
      <Skeleton query={paginatedInquiries.query}>
        {(inquiries) =>
          view === 'all' ? (
            <Table
              columns={adminAllInquiryColumns}
              data={inquiries?.data}
              keyExtractor={(inq) => inq.id}
              pagination={paginatedInquiries.pagination}
              emptyMessage={paginatedInquiries.hasFilters ? 'No inquiries match' : 'No inquiries'}
              empty={{
                icon: 'lucide:inbox',
                description:
                  'Inquiries sent between users, organizations and spaces will appear here.',
              }}
              renderItemRows={(inq) => <AdminAllInquiryRows cells={adminAllInquiryCellsFor(inq)} />}
              skeletonItemRows={<AdminAllInquiryRows cells={adminAllInquirySkeletonCells} />}
            />
          ) : (
            <Table
              columns={[
                {
                  key: 'type',
                  label: 'Type',
                  render: (inq: Inquiry) => INQUIRY_TYPE_LABELS[inq.type],
                  skeleton: <SkeletonText width="10rem" />,
                },
                {
                  key: 'status',
                  label: 'Status',
                  render: (inq: Inquiry) => <InquiryStatusBadge inquiry={inq} />,
                  skeleton: <Badge tone="muted">pending</Badge>,
                },
                {
                  key: 'source',
                  label: 'Source',
                  render: (inq: Inquiry) => inquiryPartyDisplayName(inq, 'source'),
                  skeleton: <SkeletonText width="8rem" />,
                },
                {
                  key: 'target',
                  label: 'Target',
                  render: (inq: Inquiry) => inquiryPartyDisplayName(inq, 'target'),
                  skeleton: <SkeletonText width="8rem" />,
                },
                {
                  key: 'sentAt',
                  label: 'Sent',
                  render: (inq: Inquiry) => (inq.sentAt ? formatLocalDate(inq.sentAt) : '—'),
                  skeleton: <SkeletonText width="5.5rem" />,
                },
                {
                  key: 'expiresAt',
                  label: 'Expires',
                  render: (inq: Inquiry) => (inq.expiresAt ? formatLocalDate(inq.expiresAt) : '—'),
                  skeleton: <SkeletonText width="5.5rem" />,
                },
              ]}
              data={inquiries?.data}
              keyExtractor={(inq) => inq.id}
              pagination={paginatedInquiries.pagination}
              emptyMessage={
                paginatedInquiries.hasFilters ? 'No inquiries match' : 'No platform inquiries'
              }
              empty={{
                icon: 'lucide:inbox',
                description: 'Requests that need platform approval will show up here.',
              }}
            />
          )
        }
      </Skeleton>
    </div>
  );
};

export const AdminInquiriesPage = ({ view, filters }: AdminInquiriesPageProps) => {
  const expiredCutoff = useMemo(
    () => (filters?.includeExpired === false ? new Date() : undefined),
    [filters?.includeExpired],
  );
  const searchFields = inquiryFiltersToSearchFields(filters ?? {}, expiredCutoff);
  if (view === 'platform') searchFields.targetModel = { in: ['admin'] };

  const listSlot = inquiryQuery(
    apiQueryOptions(
      sdk.admin.inquiry.readMany,
      isEmptyObject(searchFields) ? undefined : { query: { searchFields } },
    ),
  );

  return (
    <Page
      title={view === 'platform' ? 'Platform inquiries' : 'All inquiries'}
      description={
        view === 'platform'
          ? 'Requests addressed to the platform that need an admin decision.'
          : 'Every inquiry across the platform, with controls for both sides.'
      }
    >
      <AdminInquiriesList
        key={listHashOf(listSlot.queryKey)}
        listSlot={listSlot}
        view={view}
        filters={filters}
      />
    </Page>
  );
};

const adminAllInquiryColumns = [
  { key: 'type', label: 'Type' },
  { key: 'status', label: 'Status' },
  { key: 'actor', label: 'Actor' },
  { key: 'sentAt', label: 'Sent' },
  { key: 'expiresAt', label: 'Expires' },
  { key: 'controls', label: '' },
];

type AdminAllInquiryCells = {
  type: React.ReactNode;
  status: React.ReactNode;
  source: React.ReactNode;
  target: React.ReactNode;
  sentAt: React.ReactNode;
  expiresAt: React.ReactNode;
  sourceControls: React.ReactNode;
  targetControls: React.ReactNode;
};

const adminAllInquirySkeletonCells: AdminAllInquiryCells = {
  type: <SkeletonText width="10rem" />,
  status: <Badge tone="muted">pending</Badge>,
  source: <SkeletonText width="12rem" />,
  target: <SkeletonText width="12rem" />,
  sentAt: <SkeletonText width="5.5rem" />,
  expiresAt: <SkeletonText width="5.5rem" />,
  sourceControls: <InquirySourceControlsSkeleton />,
  targetControls: <InquiryTargetControlsSkeleton />,
};

const AdminAllInquiryRows = ({ cells }: { cells: AdminAllInquiryCells }) => (
  <>
    <tr className="group-hover:bg-muted/40 transition-colors">
      <td rowSpan={2} className="px-4 py-3 text-sm align-middle">
        <SkeletonSized skeleton={adminAllInquirySkeletonCells.type}>{cells.type}</SkeletonSized>
      </td>
      <td rowSpan={2} className="px-4 py-3 text-sm align-middle">
        <SkeletonSized skeleton={adminAllInquirySkeletonCells.status}>{cells.status}</SkeletonSized>
      </td>
      <td className="px-4 pt-3 pb-1 text-sm">
        <SkeletonSized skeleton={adminAllInquirySkeletonCells.source}>
          <span className="text-xs text-muted-foreground mr-1">↑</span>
          {cells.source}
        </SkeletonSized>
      </td>
      <td rowSpan={2} className="px-4 py-3 text-sm align-middle">
        <SkeletonSized skeleton={adminAllInquirySkeletonCells.sentAt}>{cells.sentAt}</SkeletonSized>
      </td>
      <td rowSpan={2} className="px-4 py-3 text-sm align-middle">
        <SkeletonSized skeleton={adminAllInquirySkeletonCells.expiresAt}>
          {cells.expiresAt}
        </SkeletonSized>
      </td>
      <td className="px-4 pt-3 pb-1">
        <SkeletonSized skeleton={adminAllInquirySkeletonCells.sourceControls}>
          {cells.sourceControls}
        </SkeletonSized>
      </td>
    </tr>
    <tr className="group-hover:bg-muted/40 transition-colors">
      <td className="px-4 pb-3 pt-1 text-sm">
        <SkeletonSized skeleton={adminAllInquirySkeletonCells.target}>
          <span className="text-xs text-muted-foreground mr-1">↓</span>
          {cells.target}
        </SkeletonSized>
      </td>
      <td className="px-4 pb-3 pt-1">
        <SkeletonSized skeleton={adminAllInquirySkeletonCells.targetControls}>
          {cells.targetControls}
        </SkeletonSized>
      </td>
    </tr>
  </>
);

const adminAllInquiryCellsFor = (inquiry: Inquiry): AdminAllInquiryCells => {
  const entry = inquiryTypeComponentsFor(inquiry.type);
  const SourceSummary = entry?.source?.summary;
  const TargetSummary = entry?.target?.summary;
  // Registry components expect InquiryItem; the admin item is structurally compatible
  const inquiryItem = inquiry as unknown as InquiryItem;
  return {
    type: INQUIRY_TYPE_LABELS[inquiry.type] ?? inquiry.type,
    status: <InquiryStatusBadge inquiry={inquiry} />,
    source: SourceSummary ? (
      <SourceSummary inquiry={inquiryItem} />
    ) : (
      inquiryPartyDisplayName(inquiry, 'source')
    ),
    target: TargetSummary ? (
      <TargetSummary inquiry={inquiryItem} />
    ) : (
      inquiryPartyDisplayName(inquiry, 'target')
    ),
    sentAt: inquiry.sentAt ? formatLocalDate(inquiry.sentAt) : '—',
    expiresAt: inquiry.expiresAt ? formatLocalDate(inquiry.expiresAt) : '—',
    sourceControls: <InquirySourceControls inquiry={inquiryItem} />,
    targetControls: <InquiryTargetControls inquiry={inquiryItem} />,
  };
};
