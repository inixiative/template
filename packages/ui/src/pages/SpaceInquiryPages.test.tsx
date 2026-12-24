/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import type { SpaceSentManyInquiriesResponse } from '@template/sdk';
import { SpaceTransferInquiryPage } from '@template/ui/pages/SpaceTransferInquiryPage';
import { SpaceUpdateInquiryPage } from '@template/ui/pages/SpaceUpdateInquiryPage';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { screen } from '@testing-library/react';

const transfer = {
  page: <SpaceTransferInquiryPage />,
  route: 'transfer',
  submit: 'Request transfer',
};
const update = { page: <SpaceUpdateInquiryPage />, route: 'update', submit: 'Submit request' };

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
    await withPage(
      inquiry.page,
      {
        actor,
        path: `/settings/${inquiry.route}?org=${actor.organizationId}&space=${actor.spaceId}`,
        routes: {
          [`GET /api/v1/space/${actor.spaceId}/inquiries/sent`]: () =>
            jsonResponse<SpaceSentManyInquiriesResponse>(paginatedBody([], { pageSize: 10 })),
        },
      },
      async () => {
        await screen.findByText(`New ${inquiry.route} request`);
        expect(!!screen.queryByRole('button', { name: inquiry.submit })).toBe(allowed);
      },
    );
  });
}
