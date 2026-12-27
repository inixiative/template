/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import { buildInquiry } from '@template/db/test';
import type { InquiryItem, SpaceSentManyInquiriesResponse } from '@template/sdk';
import { SpaceTransferInquiryPage } from '@template/ui/pages/SpaceTransferInquiryPage';
import { SpaceUpdateInquiryPage } from '@template/ui/pages/SpaceUpdateInquiryPage';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { screen } from '@testing-library/react';
import { range } from 'es-toolkit';

const transfer = {
  page: <SpaceTransferInquiryPage />,
  route: 'transfer',
  submit: 'Request transfer',
};
const update = { page: <SpaceUpdateInquiryPage />, route: 'update', submit: 'Submit request' };

type Actor = Awaited<ReturnType<typeof buildActorInSpace>>;

const buildSentInquiry = async ({ organizationId, spaceId }: Actor, type: InquiryItem['type']) => {
  const { entity } = await buildInquiry({
    type,
    sourceModel: 'Space',
    sourceOrganizationId: organizationId,
    sourceSpaceId: spaceId,
    targetModel: 'Organization',
    targetOrganizationId: organizationId,
  });
  return entity.__serialize() as InquiryItem;
};

const buildTenArtifactTransfers = (actor: Actor) =>
  Promise.all(range(10).map(() => buildSentInquiry(actor, 'transferArtifact')));

const withInquiryPage = (
  { page, route }: typeof transfer,
  actor: Actor,
  sentInquiries: InquiryItem[],
  check: PageRun,
) =>
  withPage(
    page,
    {
      actor,
      path: `/settings/${route}?org=${actor.organizationId}&space=${actor.spaceId}`,
      routes: {
        [`GET /api/v1/space/${actor.spaceId}/inquiries/sent`]: (_request, url) => {
          const requestedType = url.searchParams.get('searchFields[type][in]');
          const matching = sentInquiries.filter(
            (sent) => !requestedType || sent.type === requestedType,
          );
          return jsonResponse<SpaceSentManyInquiriesResponse>(
            paginatedBody(matching.slice(0, 10), { pageSize: 10, total: matching.length }),
          );
        },
      },
    },
    check,
  );

for (const [inquiry, roles, allowed] of [
  [transfer, { organization: 'owner' }, true],
  [update, { organization: 'owner' }, true],
  [transfer, { organization: 'admin' }, false],
  [transfer, { space: 'owner' }, false],
  [update, { space: 'owner' }, true],
  [update, { space: 'admin' }, false],
] as const) {
  test(`${inquiry.route} action for ${JSON.stringify(roles)} is ${allowed ? 'visible' : 'hidden'}`, async () => {
    const actor = await buildActorInSpace(roles);
    await withInquiryPage(inquiry, actor, await buildTenArtifactTransfers(actor), async () => {
      await screen.findByText(`New ${inquiry.route} request`);
      expect(!!screen.queryByRole('button', { name: inquiry.submit })).toBe(allowed);
    });
  });
}

for (const [inquiry, type, title] of [
  [transfer, 'transferSpace', 'Transfer in progress'],
  [update, 'updateSpace', 'Update request in progress'],
] as const) {
  test(`an open ${inquiry.route} request is found behind ten newer requests of another type`, async () => {
    const actor = await buildActorInSpace({ organization: 'owner' });
    const sentInquiries = [
      ...(await buildTenArtifactTransfers(actor)),
      await buildSentInquiry(actor, type),
    ];
    await withInquiryPage(inquiry, actor, sentInquiries, async () => {
      await screen.findByText(title);
      expect(screen.queryByRole('button', { name: inquiry.submit })).toBeNull();
    });
  });
}
