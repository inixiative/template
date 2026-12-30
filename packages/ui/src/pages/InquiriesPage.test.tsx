/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { describe, expect, it } from 'bun:test';
import { buildInquiry } from '@template/db/test';
import type {
  AdminInquiryReadManyResponse,
  InquiryItem,
  MeReceivedManyInquiriesResponse,
  OrganizationSentManyInquiriesResponse,
} from '@template/sdk';
import { AdminInquiriesPage } from '@template/ui/pages/AdminInquiriesPage';
import { InquiriesPage } from '@template/ui/pages/InquiriesPage';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';

const buildInquiryRow = async (overrides: Parameters<typeof buildInquiry>[0]) => {
  const { entity } = await buildInquiry(overrides);
  return entity.__serialize() as InquiryItem;
};

describe('InquiriesPage', () => {
  it('derives received status options from the SDK, filters by status/type/expiry, and searches', async () => {
    const actor = await buildActorInOrganization();
    const inquiry = await buildInquiryRow({
      type: 'inviteOrganizationUser',
      status: 'sent',
      sourceModel: 'Organization',
      sourceOrganizationId: actor.organizationId,
      targetModel: 'User',
      targetUserId: actor.me.id,
    });
    const requests: URLSearchParams[] = [];

    await withPage(
      <InquiriesPage direction="received" />,
      {
        actor,
        path: '/communications/inquiries/received',
        routes: {
          'GET /api/v1/me/inquiries/received': (_request, url) => {
            requests.push(url.searchParams);
            return jsonResponse<MeReceivedManyInquiriesResponse>(
              paginatedBody([inquiry], { pageSize: 20, total: 1 }),
            );
          },
        },
      },
      async () => {
        await screen.findByText('Received inquiries');

        const statusSelect = screen.getByLabelText('Filter by status');
        const statusValues = within(statusSelect)
          .getAllByRole('option')
          .map((option) => (option as HTMLOptionElement).value);
        expect(statusValues).toEqual(['', 'sent', 'changesRequested', 'approved', 'denied']);

        const typeSelect = screen.getByLabelText('Filter by type');
        expect(within(typeSelect).getByRole('option', { name: 'Space Request' })).toBeTruthy();

        fireEvent.change(statusSelect, { target: { value: 'approved' } });
        await waitFor(() =>
          expect(requests.at(-1)?.get('searchFields[status][equals]')).toBe('approved'),
        );

        fireEvent.change(typeSelect, { target: { value: 'createSpace' } });
        await waitFor(() =>
          expect(requests.at(-1)?.get('searchFields[type][equals]')).toBe('createSpace'),
        );

        fireEvent.click(screen.getByLabelText('Hide expired'));
        await waitFor(() =>
          expect(requests.at(-1)?.get('searchFields[expiresAt][gte]')).toBeTruthy(),
        );

        fireEvent.click(screen.getByLabelText('Hide expired'));
        expect((screen.getByLabelText('Hide expired') as HTMLInputElement).checked).toBe(false);

        fireEvent.change(statusSelect, { target: { value: '' } });
        await waitFor(() => {
          const latest = requests.at(-1);
          expect(latest?.get('searchFields[expiresAt][gte]')).toBeNull();
          expect(latest?.get('searchFields[status][equals]')).toBeNull();
          expect(latest?.get('searchFields[type][equals]')).toBe('createSpace');
        });

        fireEvent.change(screen.getByLabelText('Search inquiries'), { target: { value: 'acme' } });
        await waitFor(() => expect(requests.at(-1)?.get('search')).toBe('acme'));
      },
    );
  });

  it('resets interactive filters when page-level filters change on a mounted instance', async () => {
    const actor = await buildActorInOrganization();
    const requests: URLSearchParams[] = [];

    const SwitchingFilters = () => {
      const [bound, setBound] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setBound(true)}>
            Lock bounds
          </button>
          <InquiriesPage
            direction="sent"
            filters={bound ? { types: ['createSpace'], includeExpired: false } : undefined}
          />
        </>
      );
    };

    await withPage(
      <SwitchingFilters />,
      {
        actor,
        path: `/communications/inquiries/sent?org=${actor.organizationId}`,
        routes: {
          [`GET /api/v1/organization/${actor.organizationId}/inquiries/sent`]: (_request, url) => {
            requests.push(url.searchParams);
            return jsonResponse<OrganizationSentManyInquiriesResponse>(
              paginatedBody([], { pageSize: 20, total: 0 }),
            );
          },
        },
      },
      async () => {
        await screen.findByText('No sent inquiries');

        fireEvent.change(screen.getByLabelText('Filter by type'), {
          target: { value: 'updateSpace' },
        });
        fireEvent.click(screen.getByLabelText('Hide expired'));
        await waitFor(() => {
          const latest = requests.at(-1);
          expect(latest?.get('searchFields[type][equals]')).toBe('updateSpace');
          expect(latest?.getAll('searchFields[expiresAt][gte]')).toHaveLength(1);
        });

        fireEvent.click(screen.getByRole('button', { name: 'Lock bounds' }));
        await waitFor(() => {
          const latest = requests.at(-1);
          expect(latest?.get('searchFields[type][in]')).toBe('createSpace');
          expect(latest?.get('searchFields[type][equals]')).toBeNull();
          expect(latest?.getAll('searchFields[expiresAt][gte]')).toHaveLength(1);
        });
      },
    );
  });

  it('combines page-bound type filters with interactive status filters on sent inquiries', async () => {
    const actor = await buildActorInOrganization();
    const requests: URLSearchParams[] = [];

    await withPage(
      <InquiriesPage direction="sent" filters={{ types: ['createSpace'] }} />,
      {
        actor,
        path: `/spaces/applications?org=${actor.organizationId}`,
        routes: {
          [`GET /api/v1/organization/${actor.organizationId}/inquiries/sent`]: (_request, url) => {
            requests.push(url.searchParams);
            return jsonResponse<OrganizationSentManyInquiriesResponse>(
              paginatedBody([], { pageSize: 20, total: 0 }),
            );
          },
        },
      },
      async () => {
        await screen.findByText('No sent inquiries');
        expect(screen.queryByLabelText('Filter by type')).toBeNull();

        const statusSelect = screen.getByLabelText('Filter by status');
        const statusValues = within(statusSelect)
          .getAllByRole('option')
          .map((option) => (option as HTMLOptionElement).value);
        expect(statusValues).toEqual([
          '',
          'draft',
          'sent',
          'changesRequested',
          'approved',
          'denied',
          'canceled',
        ]);

        fireEvent.change(statusSelect, { target: { value: 'sent' } });
        await waitFor(() => {
          const latest = requests.at(-1);
          expect(latest?.get('searchFields[type][in]')).toBe('createSpace');
          expect(latest?.get('searchFields[status][equals]')).toBe('sent');
        });
        expect(await screen.findByText('No inquiries match')).toBeTruthy();
      },
    );
  });
});

describe('AdminInquiriesPage', () => {
  it('combines platform targetModel bounds with SDK-derived type and status filters', async () => {
    const actor = await buildActor();
    const requests: URLSearchParams[] = [];

    await withPage(
      <AdminInquiriesPage view="platform" />,
      {
        actor,
        path: '/communications/inquiries/platform',
        routes: {
          'GET /api/admin/inquiry': (_request, url) => {
            requests.push(url.searchParams);
            return jsonResponse<AdminInquiryReadManyResponse>(
              paginatedBody([], { pageSize: 20, total: 0 }),
            );
          },
        },
      },
      async () => {
        await screen.findByText('No platform inquiries');

        fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'sent' } });
        fireEvent.change(screen.getByLabelText('Filter by type'), {
          target: { value: 'createSpace' },
        });

        await waitFor(() => {
          const latest = requests.at(-1);
          expect(latest?.get('searchFields[targetModel][in]')).toBe('admin');
          expect(latest?.get('searchFields[status][equals]')).toBe('sent');
          expect(latest?.get('searchFields[type][equals]')).toBe('createSpace');
        });
        expect(await screen.findByText('No inquiries match')).toBeTruthy();
      },
    );
  });
});
