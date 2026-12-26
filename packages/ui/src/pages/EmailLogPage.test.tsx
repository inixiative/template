/**
 * @atlas
 * @kind test
 * @partOf primitive:ui, feature:email
 * @uses none
 */
import { expect, it } from 'bun:test';
import type { AdminCommunicationLogReadManyResponse } from '@template/sdk';
import { EmailLogPage } from '@template/ui/pages/EmailLogPage';
import { buildActor } from '@template/ui/test/buildActor';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { type ReactElement, useState } from 'react';

const failed: AdminCommunicationLogReadManyResponse['data'][number] = {
  id: '01900000-0000-7000-8000-000000000001',
  createdAt: '2026-12-25T17:00:00.000Z',
  sendKey: 'user.passwordResetRequested:password-reset:synthetic',
  address: 'failed@example.com',
  status: 'failed',
  reasonCode: 'permanent',
  error: 'The mailbox does not exist',
};

const run = async (
  page: ReactElement,
  check: (requests: URLSearchParams[]) => ReturnType<PageRun>,
) => {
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
      },
    },
    () => check(requests),
  );
};

it('says why an email failed, and starts on page 1 when the status filter changes', async () => {
  await run(<EmailLogPage />, async (requests) => {
    await screen.findByText('failed@example.com');
    expect(screen.getByText('The mailbox does not exist')).toBeTruthy();
    expect(screen.getByText('Permanent')).toBeTruthy();
    expect(screen.getByText(failed.sendKey)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(requests.at(-1)?.get('page')).toBe('2'));

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'failed' } });
    await waitFor(() => expect(requests.at(-1)?.get('searchFields[status]')).toBe('failed'));
    expect(requests.at(-1)?.get('page')).toBe('1');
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
    fireEvent.change(screen.getByLabelText('Search emails'), { target: { value: 'mailbox' } });
    await waitFor(() => expect(requests.at(-1)?.get('search')).toBe('mailbox'));
    await waitFor(() => expect(JSON.stringify(window.history.state)).toContain('mailbox'));

    toggle();
    toggle();
    expect(await screen.findByDisplayValue('mailbox')).toBeTruthy();
  });
});
