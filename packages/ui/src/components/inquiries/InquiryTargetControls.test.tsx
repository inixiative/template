/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { buildOrganization, buildOrganizationUser, buildToken } from '@template/db/test';
import { ActorModel } from '@template/permissions/client';
import type { InquiryItem } from '@template/sdk';
import { InquiryTargetControls } from '@template/ui/components/inquiries/InquiryTargetControls';
import { receivedInquiryContextQueries } from '@template/ui/lib/inquiries/contextQueries';
import { useAppStore } from '@template/ui/store';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { assign } from 'lodash-es';

const initialState = useAppStore.getState();
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let client: QueryClient;
let inquiry: InquiryItem;
const row = {
  resource: 'Space',
  actions: ['read'],
  sourceModel: 'Organization',
  sourceId: 'o1',
  sourcePath: 'organization',
  where: { field: 'name', operator: 'equals', value: 'design' },
};
const bodies: unknown[] = [];
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(async () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { entity: organization } = await buildOrganization();
  const { entity: token } = await buildToken({ ownerModel: 'Organization' }, { organization });
  useAppStore.getState().permissions.clear();
  const { permix } = useAppStore.getState().permissions;
  await permix.setup([
    { resource: 'db:Organization', id: organization.id, actions: { manage: true } },
  ]);
  permix.setActor({ model: ActorModel.User, record: { id: 'admin' } });
  inquiry = {
    id: 'inquiry-1',
    updatedAt: '2026-12-11T09:00:00.000Z',
    status: 'sent',
    type: 'changeEntitlements',
    sourceModel: 'User',
    targetModel: 'Token',
    targetOrganizationId: organization.id,
    targetOrganization: organization.__serialize(),
    targetTokenId: token.id,
    targetToken: token.__serialize(),
    content: { add: [row], remove: ['remove-this', 'keep-this'] },
  } as unknown as InquiryItem;
  bodies.length = 0;
  const intercept = async (request: RequestInfo | URL) => {
    if ((request as Request).method === 'GET') return Response.json({ data: [inquiry] });
    bodies.push(await (request as Request).json());
    return Response.json({ data: {} });
  };
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
    assign(intercept, { preconnect: fetch.preconnect }),
  );
});

afterEach(() => {
  cleanup();
  fetchSpy.mockRestore();
  client.clear();
  useAppStore.setState(initialState);
});

const received = async () => {
  const result = await client.fetchQuery(
    receivedInquiryContextQueries({
      type: 'organization',
      organization: inquiry.targetOrganization!,
    }),
  );
  return result.data[0]!;
};

const controls = (item: InquiryItem) => (
  <QueryClientProvider client={client}>
    <InquiryTargetControls inquiry={item} />
  </QueryClientProvider>
);

describe('reviewing a received inquiry', () => {
  it('submits the reviewed version and complete selected rows, even after a refetch', async () => {
    const view = render(controls(await received()));
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    fireEvent.click(button('Review'));
    fireEvent.click(screen.getByRole('checkbox', { name: /keep-this/ }));
    view.rerender(
      controls({ ...inquiry, updatedAt: '2026-12-11T09:05:00.000Z', content: { remove: ['new'] } }),
    );
    fireEvent.click(button('Approve selected'));
    await waitFor(() =>
      expect(bodies).toEqual([
        {
          status: 'approved',
          expectedUpdatedAt: inquiry.updatedAt,
          add: [row],
          remove: ['remove-this'],
        },
      ]),
    );
  });

  it('cannot approve nothing and declines without copying the proposed grants', async () => {
    render(controls(await received()));
    fireEvent.click(button('Review'));
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    expect(button('Approve selected').hasAttribute('disabled')).toBe(true);
    fireEvent.click(button('Cancel'));
    fireEvent.click(button('Decline'));
    await waitFor(() =>
      expect(bodies).toEqual([{ status: 'denied', expectedUpdatedAt: inquiry.updatedAt }]),
    );
  });

  it('disables review for an organization admin when the token belongs to a member', async () => {
    const { entity: member } = await buildOrganizationUser({
      organizationId: inquiry.targetOrganizationId!,
    });
    inquiry = {
      ...inquiry,
      targetUserId: member.userId,
      targetToken: {
        ...inquiry.targetToken!,
        ownerModel: 'OrganizationUser',
        userId: member.userId,
      },
      targetOrganizationUser: member.__serialize(),
    };
    render(controls(await received()));
    expect(button('Review').hasAttribute('disabled')).toBe(true);
  });
});
