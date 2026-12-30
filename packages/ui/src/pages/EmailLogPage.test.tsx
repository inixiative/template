/**
 * @atlas
 * @kind test
 * @partOf primitive:ui, feature:email
 * @uses none
 */
import { expect, it } from 'bun:test';
import {
  CommunicationChannel,
  CommunicationLogSenderModel,
  CommunicationReasonCode,
  CommunicationStatus,
} from '@template/db/generated/client/enums';
import { buildCommunicationLog } from '@template/db/test';
import type {
  AdminCommunicationLogReadLensResponse,
  AdminCommunicationLogReadManyResponse,
} from '@template/sdk';
import { EmailLogPage } from '@template/ui/pages/EmailLogPage';
import { buildActor } from '@template/ui/test/buildActor';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { type ReactElement, useState } from 'react';

const TEMPLATE_ID = '01900000-0000-7000-8000-000000000010';
const TEMPLATE_SLUG = 'password-reset';
const COMPONENT_SLUG = 'brand-footer';

const buildFailedLog = async (): Promise<AdminCommunicationLogReadManyResponse['data'][number]> => {
  const { entity } = await buildCommunicationLog({
    senderModel: CommunicationLogSenderModel.platform,
    channel: CommunicationChannel.email,
    sendKey: 'user.passwordResetRequested:password-reset:synthetic',
    address: 'failed@example.com',
    status: CommunicationStatus.failed,
    reasonCode: CommunicationReasonCode.permanent,
    error: 'The mailbox does not exist',
    emailTemplateId: TEMPLATE_ID,
  });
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

const sampleLens: AdminCommunicationLogReadLensResponse['data'] = {
  source: { maps: {}, mapName: 'prisma', model: 'CommunicationLog' },
  sourceValues: [
    {
      model: 'EmailTemplate',
      field: 'slug',
      options: [{ value: TEMPLATE_SLUG, label: 'Password Reset' }],
    },
    {
      model: 'EmailComponent',
      field: 'slug',
      options: [{ value: COMPONENT_SLUG }],
    },
  ],
  decoration: { facets: [] },
};

const run = async (
  page: ReactElement,
  check: (requests: URLSearchParams[], failedSendKey: string) => ReturnType<PageRun>,
) => {
  const failed = await buildFailedLog();
  const requests: URLSearchParams[] = [];
  await withPage(
    page,
    {
      actor: await buildActor(),
      path: '/communications/emailLog',
      routes: {
        'GET /api/admin/communicationLog': (_request, url) => {
          requests.push(url.searchParams);
          return jsonResponse<AdminCommunicationLogReadManyResponse>(
            paginatedBody([failed], { pageSize: 20, total: 41 }),
          );
        },
        'GET /api/admin/communicationLog/readLens': () =>
          jsonResponse<AdminCommunicationLogReadLensResponse>({ data: sampleLens }),
      },
    },
    () => check(requests, failed.sendKey),
  );
};

it('says why a message failed and filters by status, channel, template, and component', async () => {
  await run(<EmailLogPage />, async (requests, sendKey) => {
    await screen.findByText('failed@example.com');
    expect(screen.getByText('The mailbox does not exist')).toBeTruthy();
    expect(screen.getByText('Permanent')).toBeTruthy();
    expect(screen.getByText(sendKey)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(requests.at(-1)?.get('page')).toBe('2'));

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'failed' } });
    await waitFor(() =>
      expect(requests.at(-1)?.get('searchFields[status][equals]')).toBe('failed'),
    );
    expect(requests.at(-1)?.get('page')).toBe('1');

    fireEvent.change(screen.getByLabelText('Filter by channel'), { target: { value: 'email' } });
    await waitFor(() =>
      expect(requests.at(-1)?.get('searchFields[channel][equals]')).toBe('email'),
    );

    await screen.findByRole('option', { name: 'Password Reset' });
    fireEvent.change(screen.getByLabelText('Filter by template'), {
      target: { value: TEMPLATE_SLUG },
    });
    await waitFor(() =>
      expect(requests.at(-1)?.get('searchFields[emailTemplate][slug][equals]')).toBe(TEMPLATE_SLUG),
    );

    fireEvent.change(screen.getByLabelText('Filter by component'), {
      target: { value: COMPONENT_SLUG },
    });
    await waitFor(() =>
      expect(
        requests.at(-1)?.get('searchFields[componentVersions][some][emailComponent][slug][equals]'),
      ).toBe(COMPONENT_SLUG),
    );
  });
});

it('keeps the search when you leave the page and come back', async () => {
  const ReopeningPage = () => {
    const [isOpen, setIsOpen] = useState(true);
    return (
      <>
        <button type="button" onClick={() => setIsOpen(!isOpen)}>
          Toggle
        </button>
        {isOpen && <EmailLogPage />}
      </>
    );
  };
  const toggle = () => fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));

  await run(<ReopeningPage />, async (requests) => {
    await screen.findByText('failed@example.com');
    fireEvent.change(screen.getByLabelText('Search communications'), {
      target: { value: 'mailbox' },
    });
    await waitFor(() => expect(requests.at(-1)?.get('search')).toBe('mailbox'));
    await waitFor(() => expect(JSON.stringify(window.history.state)).toContain('mailbox'));

    toggle();
    toggle();
    expect(await screen.findByDisplayValue('mailbox')).toBeTruthy();
  });
});
