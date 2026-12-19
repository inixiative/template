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
import { buildSpaceScenario } from '@template/ui/test/organizationFixtures';
import { jsonResponse, pageBody } from '@template/ui/test/responses';
import { type PageRun, withPage } from '@template/ui/test/withPage';
import { screen } from '@testing-library/react';

const transfer = {
  page: <SpaceTransferInquiryPage />,
  route: 'transfer',
  submit: 'Request transfer',
};
const update = { page: <SpaceUpdateInquiryPage />, route: 'update', submit: 'Submit request' };

type Inquiry = typeof transfer | typeof update;
type Roles = Parameters<typeof buildSpaceScenario>[0];
const withInquiry = async (inquiry: Inquiry, roles: Roles, run: PageRun) => {
  const actor = await buildSpaceScenario(roles);
  const path = `/settings/${inquiry.route}?org=${actor.organizationId}&space=${actor.spaceId}`;
  const endpoint = `/api/v1/space/${actor.spaceId}/inquiries`;
  await withPage(
    inquiry.page,
    {
      actor,
      path,
      routes: {
        [`GET ${endpoint}/sent`]: () =>
          jsonResponse<SpaceSentManyInquiriesResponse>(pageBody([], { pageSize: 10 })),
      },
    },
    async (controls) => {
      await screen.findByText(`New ${inquiry.route} request`);
      await run(controls);
    },
  );
};

for (const [inquiry, roles, allowed] of [
  [transfer, { organization: 'owner' }, true],
  [update, { organization: 'owner' }, true],
  [transfer, { organization: 'admin' }, false],
  [transfer, { space: 'owner' }, false],
  [update, { space: 'owner' }, true],
  [update, { space: 'admin' }, false],
] as const) {
  test(`${inquiry.route} action for ${JSON.stringify(roles)} is ${allowed ? 'visible' : 'hidden'}`, async () => {
    await withInquiry(inquiry, roles, async () => {
      expect(!!screen.queryByRole('button', { name: inquiry.submit })).toBe(allowed);
    });
  });
}
