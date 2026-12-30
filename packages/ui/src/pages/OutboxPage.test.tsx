/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui
 */
import { describe, expect, it } from 'bun:test';
import {
  CommunicationChannel,
  CommunicationLogSenderModel,
  CommunicationStatus,
} from '@template/db/generated/client/enums';
import { buildCommunicationLog } from '@template/db/test';
import type {
  MeReadLensCommunicationLogResponse,
  MeReadManyCommunicationLogsResponse,
  OrganizationReadLensCommunicationLogResponse,
  OrganizationReadManyCommunicationLogsResponse,
  OrganizationUserReadLensCommunicationLogResponse,
  OrganizationUserReadManyCommunicationLogsResponse,
} from '@template/sdk';
import { OutboxPage } from '@template/ui/pages/OutboxPage';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';

type LogRow = MeReadManyCommunicationLogsResponse['data'][number];

const buildLogRow = async (
  overrides: Parameters<typeof buildCommunicationLog>[0],
): Promise<LogRow> => {
  const { entity } = await buildCommunicationLog(overrides);
  const serialized = entity.__serialize();
  return {
    id: serialized.id,
    createdAt: serialized.createdAt,
    sentAt: serialized.sentAt ?? null,
    channel: serialized.channel,
    kind: serialized.kind ?? null,
    sendKey: serialized.sendKey,
    address: serialized.address,
    status: serialized.status,
    reasonCode: serialized.reasonCode ?? null,
    error: serialized.error ?? null,
    emailTemplateId: serialized.emailTemplateId ?? null,
  };
};

const makeLens = (
  templates: { value: string; label: string }[] = [],
  components: { value: string; label: string }[] = [],
): MeReadLensCommunicationLogResponse['data'] => ({
  source: { maps: {}, mapName: 'prisma', model: 'CommunicationLog' },
  sourceValues: [
    { model: 'EmailTemplate', field: 'slug', options: templates },
    { model: 'EmailComponent', field: 'slug', options: components },
  ],
  decoration: { facets: [] },
});

describe('OutboxPage', () => {
  it('loads personal outbox and lens in user context', async () => {
    const actor = await buildActor();
    const row = await buildLogRow({
      senderModel: CommunicationLogSenderModel.User,
      senderUserId: actor.me.id,
      channel: CommunicationChannel.email,
      status: CommunicationStatus.sent,
      address: 'personal@example.com',
    });

    await withPage(
      <OutboxPage />,
      {
        actor,
        path: '/communications/outbox',
        routes: {
          'GET /api/v1/me/communicationLogs': () =>
            jsonResponse<MeReadManyCommunicationLogsResponse>(
              paginatedBody([row], { pageSize: 20 }),
            ),
          'GET /api/v1/me/communicationLog/readLens': () =>
            jsonResponse<MeReadLensCommunicationLogResponse>({ data: makeLens() }),
        },
      },
      async () => {
        expect(await screen.findByText('personal@example.com')).toBeTruthy();
        expect(screen.queryByRole('tab')).toBeNull();
      },
    );
  });

  it('splits tenant and member outboxes via TenantOwnerTabs in organization context', async () => {
    const actor = await buildActorInSpace({ organization: 'member' });
    const { organizationId } = actor;
    const organizationUserId = actor.me.organizationUsers[0].id;

    const orgRow = await buildLogRow({
      senderModel: CommunicationLogSenderModel.Organization,
      senderOrganizationId: organizationId,
      address: 'org-outbox@example.com',
      status: CommunicationStatus.sent,
    });
    const memberRow = await buildLogRow({
      senderModel: CommunicationLogSenderModel.OrganizationUser,
      senderOrganizationId: organizationId,
      senderUserId: actor.me.id,
      address: 'member-outbox@example.com',
      status: CommunicationStatus.sent,
    });

    const memberRequests: URLSearchParams[] = [];
    const memberTemplateSlug = 'personal-followup';

    await withPage(
      <OutboxPage />,
      {
        actor,
        path: `/communications/outbox?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/communicationLogs`]: () =>
            jsonResponse<OrganizationReadManyCommunicationLogsResponse>(
              paginatedBody([orgRow], { pageSize: 20 }),
            ),
          [`GET /api/v1/organization/${organizationId}/communicationLog/readLens`]: () =>
            jsonResponse<OrganizationReadLensCommunicationLogResponse>({
              data: makeLens([{ value: 'org-newsletter', label: 'Org Newsletter' }]),
            }),
          [`GET /api/v1/organizationUser/${organizationUserId}/communicationLogs`]: (
            _request,
            url,
          ) => {
            memberRequests.push(url.searchParams);
            return jsonResponse<OrganizationUserReadManyCommunicationLogsResponse>(
              paginatedBody([memberRow], { pageSize: 20 }),
            );
          },
          [`GET /api/v1/organizationUser/${organizationUserId}/communicationLog/readLens`]: () =>
            jsonResponse<OrganizationUserReadLensCommunicationLogResponse>({
              data: makeLens([{ value: memberTemplateSlug, label: 'Personal Followup' }]),
            }),
        },
      },
      async () => {
        expect(await screen.findByText('org-outbox@example.com')).toBeTruthy();

        fireEvent.click(screen.getByRole('tab', { name: /Yours in/ }));
        expect(await screen.findByText('member-outbox@example.com')).toBeTruthy();

        await screen.findByRole('option', { name: 'Personal Followup' });
        fireEvent.change(screen.getByLabelText('Filter by template'), {
          target: { value: memberTemplateSlug },
        });
        await waitFor(() =>
          expect(memberRequests.at(-1)?.get('searchFields[emailTemplate][slug][equals]')).toBe(
            memberTemplateSlug,
          ),
        );
      },
    );
  });

  it('shows only member outbox for an organization viewer without calling the tenant outbox endpoint', async () => {
    const actor = await buildActorInSpace({ organization: 'viewer' });
    const { organizationId } = actor;
    const organizationUserId = actor.me.organizationUsers[0].id;

    let tenantCalled = false;
    const memberRow = await buildLogRow({
      senderModel: CommunicationLogSenderModel.OrganizationUser,
      senderOrganizationId: organizationId,
      senderUserId: actor.me.id,
      address: 'viewer-own@example.com',
      status: CommunicationStatus.sent,
    });

    await withPage(
      <OutboxPage />,
      {
        actor,
        path: `/communications/outbox?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/communicationLogs`]: () => {
            tenantCalled = true;
            return new Response(null, { status: 403 });
          },
          [`GET /api/v1/organizationUser/${organizationUserId}/communicationLogs`]: () =>
            jsonResponse<OrganizationUserReadManyCommunicationLogsResponse>(
              paginatedBody([memberRow], { pageSize: 20 }),
            ),
          [`GET /api/v1/organizationUser/${organizationUserId}/communicationLog/readLens`]: () =>
            jsonResponse<OrganizationUserReadLensCommunicationLogResponse>({ data: makeLens() }),
        },
      },
      async () => {
        expect(await screen.findByText('viewer-own@example.com')).toBeTruthy();
        expect(screen.queryByRole('tab')).toBeNull();
        expect(tenantCalled).toBe(false);
      },
    );
  });
});
