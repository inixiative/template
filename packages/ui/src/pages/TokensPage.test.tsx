/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk, primitive:testFactories
 */
import { expect, test } from 'bun:test';
import { buildToken } from '@template/db/test';
import {
  type MeCreateTokenData,
  type MeCreateTokenResponse,
  type MeReadManyTokensResponse,
  meReadManyTokensQueryKey,
  type OrganizationReadManyTokensResponse,
  type OrganizationUserReadManyTokensResponse,
} from '@template/sdk';
import { TokensPage } from '@template/ui/pages/TokensPage';
import { answerConfirmation } from '@template/ui/test/answerConfirmation';
import { baseRecordFields } from '@template/ui/test/baseRecordFields';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { clickModalBackdrop } from '@template/ui/test/clickModalBackdrop';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { pick } from 'es-toolkit';

const KEY = 'tmpl_once_only_secret';
const path = '/settings/tokens';
type Token = Omit<MeCreateTokenResponse['data'], 'key'>;
type Creation = MeCreateTokenData['body'];

const resolveExpiry = (expiresAt: Creation['expiresAt']): Date | null => {
  if (!expiresAt) return null;
  return typeof expiresAt === 'string'
    ? new Date(expiresAt)
    : new Date(Date.now() + expiresAt.relativeMs);
};

const token = async (
  { name, expiresAt }: Creation,
  owner: Pick<Token, 'ownerModel' | 'userId' | 'organizationId'>,
): Promise<Token> => {
  const { entity } = await buildToken({
    name,
    ...owner,
    expiresAt: resolveExpiry(expiresAt),
  });
  return {
    ...pick(entity.__serialize(), [
      ...baseRecordFields,
      'name',
      'keyPrefix',
      'isActive',
      'role',
      'expiresAt',
    ] as const),
    ...owner,
    spaceId: null,
    integrationId: null,
    full: false,
    rateLimitPerSecond: null,
    lastUsedAt: null,
    targetEntitlements: [],
  };
};
const personal = (userId: string) =>
  ({ ownerModel: 'User', userId, organizationId: null }) as const;
const personalRow = (token: Token): MeReadManyTokensResponse['data'][number] => ({
  ...token,
  organization: null,
  organizationUser: null,
  space: null,
  spaceUser: null,
});
const personalList = (data: MeReadManyTokensResponse['data']) =>
  jsonResponse<MeReadManyTokensResponse>(paginatedBody(data, { pageSize: 10 }));
const submitTokenForm = (name: string, expiry?: string) => {
  fireEvent.click(screen.getAllByRole('button', { name: /Create token/i })[0]);
  const expires = screen.getByLabelText('Expires') as HTMLSelectElement;
  expect(expires.value).toBe('never');
  if (expiry) fireEvent.change(expires, { target: { value: expiry } });
  fireEvent.change(screen.getByLabelText('Token Name'), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Create Token' }));
};

test('creating a token reveals the key once and lists its expiry without ever caching the key', async () => {
  const actor = await buildActor();
  const created: Creation[] = [];
  const rows: MeReadManyTokensResponse['data'] = [];
  await withPage(
    <TokensPage />,
    {
      actor,
      path,
      routes: {
        'GET /api/v1/me/tokens': () => personalList(rows),
        'POST /api/v1/me/tokens': async (request) => {
          const body: Creation = await request.json();
          created.push(body);
          const row = await token(body, personal(actor.me.id));
          rows.push(personalRow(row));
          return jsonResponse<MeCreateTokenResponse>({ data: { ...row, key: KEY } }, 201);
        },
      },
    },
    async ({ queryClient }) => {
      const checkList = () =>
        waitFor(() => {
          const [[, cached] = []] = queryClient.getQueriesData<MeReadManyTokensResponse>({
            queryKey: meReadManyTokensQueryKey(),
          });
          expect(cached?.data.map(({ id }) => id).sort()).toEqual(rows.map(({ id }) => id).sort());
        });
      const queriesHoldingKey = new Set<string>();
      queryClient.getQueryCache().subscribe(({ query }) => {
        if (JSON.stringify(query.state)?.includes(KEY)) queriesHoldingKey.add(query.queryHash);
      });
      await screen.findByText('No API tokens created yet');
      const before = Date.now();
      submitTokenForm('CI deploy', '7');
      await screen.findByText('This will never be shown again.');
      const revealed = screen.getByLabelText('API token') as HTMLInputElement;
      expect(revealed.value).toBe(KEY);
      await waitFor(() => expect(document.activeElement).toBe(revealed));
      expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
      clickModalBackdrop();
      expect(screen.getByText('This will never be shown again.')).toBeTruthy();
      const week = 7 * 86_400_000;
      expect(created[0]?.expiresAt).toEqual({ relativeMs: week });
      const expiresAt = Date.parse(rows[0]?.expiresAt ?? '');
      expect(expiresAt).toBeGreaterThanOrEqual(before + week);
      expect(expiresAt).toBeLessThanOrEqual(Date.now() + week);
      await screen.findByText(new Date(expiresAt).toLocaleDateString());
      expect(screen.getByText('CI deploy')).toBeTruthy();
      expect(screen.queryByText('Invalid Date')).toBeNull();
      await checkList();
      fireEvent.click(screen.getByRole('button', { name: "I've saved it" }));
      expect(screen.queryByText('This will never be shown again.')).toBeNull();
      expect(screen.queryByDisplayValue(KEY)).toBeNull();
      const createButton = screen.getByRole('button', { name: 'Create token' });
      await waitFor(() => expect(document.activeElement).toBe(createButton));
      submitTokenForm('Forever');
      await screen.findByText('Forever');
      await waitFor(() => expect(created).toHaveLength(2));
      expect(created[1]?.expiresAt).toBeNull();
      await checkList();
      expect([...queriesHoldingKey]).toEqual([]);
    },
  );
});

test('a 204 removes exactly the requested token', async () => {
  const actor = await buildActor();
  const old = await token({ name: 'Old token' }, personal(actor.me.id));
  let deletes = 0;
  await withPage(
    <TokensPage />,
    {
      actor,
      path,
      routes: {
        'GET /api/v1/me/tokens': () => personalList(deletes ? [] : [personalRow(old)]),
        [`DELETE /api/v1/token/${old.id}`]: () => {
          deletes++;
          return new Response(null, { status: 204 });
        },
      },
    },
    async ({ queryClient }) => {
      fireEvent.click(await screen.findByRole('button', { name: 'Delete Old token' }));
      await answerConfirmation('Delete token');
      await waitFor(() =>
        expect(
          queryClient
            .getMutationCache()
            .getAll()
            .map((m) => m.state.status),
        ).toEqual(['success']),
      );
      expect(screen.queryByText('Old token')).toBeNull();
      expect(deletes).toBe(1);
    },
  );
});

test('a member sees OrganizationUser and Organization tokens under their respective owners', async () => {
  const actor = await buildActorInOrganization('member');
  const membership = actor.me.organizationUsers[0];
  const mine = await token(
    { name: 'Mine here' },
    { ownerModel: 'OrganizationUser', userId: actor.me.id, organizationId: actor.organizationId },
  );
  const theirs = await token(
    { name: 'Org deploy' },
    { ownerModel: 'Organization', userId: null, organizationId: actor.organizationId },
  );
  const reads: string[] = [];
  const makeTokenListHandler = (row: Token) => () => {
    reads.push(row.id);
    return jsonResponse<
      OrganizationReadManyTokensResponse & OrganizationUserReadManyTokensResponse
    >(paginatedBody([row], { pageSize: 10 }));
  };
  await withPage(
    <TokensPage />,
    {
      actor,
      path: `${path}?org=${actor.organizationId}`,
      routes: {
        [`GET /api/v1/organizationUser/${membership.id}/tokens`]: makeTokenListHandler(mine),
        [`GET /api/v1/organization/${actor.organizationId}/tokens`]: makeTokenListHandler(theirs),
      },
    },
    async () => {
      await screen.findByText(mine.name);
      await screen.findByText(theirs.name);
      const member = screen.getByTestId('tokens-member');
      const tenant = screen.getByTestId('tokens-tenant');
      expect(member.textContent).toContain(mine.name);
      expect(member.textContent).not.toContain(theirs.name);
      expect(tenant.textContent).toContain(theirs.name);
      expect(tenant.textContent).not.toContain(mine.name);
      expect(reads.sort()).toEqual([mine.id, theirs.id].sort());
    },
  );
});
