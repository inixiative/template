/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui
 */
import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { buildEmailTemplate, buildUser } from '@template/db/test';
import type {
  MeReadManyEmailTemplatesResponse,
  OrganizationReadManyEmailTemplatesResponse,
} from '@template/sdk';
import { EmailTemplatesPage } from '@template/ui/pages/EmailTemplatesPage';
import { useAppStore } from '@template/ui/store';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { act, fireEvent, screen } from '@testing-library/react';

type TemplateRow = OrganizationReadManyEmailTemplatesResponse['data'][number];

const buildTemplateRow = async (
  overrides: Parameters<typeof buildEmailTemplate>[0],
  extras?: Partial<Pick<TemplateRow, 'missingComponentSlugs'>>,
): Promise<TemplateRow> => {
  const { entity } = await buildEmailTemplate(overrides);
  const serialized = entity.__serialize() as Omit<TemplateRow, 'missingComponentSlugs'>;
  return {
    ...serialized,
    organizationId: serialized.organizationId ?? null,
    spaceId: serialized.spaceId ?? null,
    userId: serialized.userId ?? null,
    missingComponentSlugs: extras?.missingComponentSlugs ?? [],
  };
};

const mockViewportWidth = (widthPx: number) =>
  spyOn(window, 'matchMedia').mockImplementation((query: string) => {
    const minMatch = query.match(/min-width:\s*(\d+)px/);
    const matches = minMatch ? widthPx >= Number(minMatch[1]) : false;
    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  });

describe('EmailTemplatesPage', () => {
  let matchMediaSpy: ReturnType<typeof spyOn<typeof window, 'matchMedia'>> | null = null;

  afterEach(() => {
    matchMediaSpy?.mockRestore();
    matchMediaSpy = null;
  });

  it('keeps the page header and master-detail skeleton during loading, then renders empty state', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { organizationId } = actor;

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    await withPage(
      <EmailTemplatesPage />,
      {
        actor,
        path: `/communications/emails/templates?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailTemplates`]: async () => {
            await gate;
            return jsonResponse<OrganizationReadManyEmailTemplatesResponse>(
              paginatedBody<TemplateRow>([], { pageSize: 10 }),
            );
          },
        },
      },
      async () => {
        expect(screen.getByRole('heading', { name: 'Email templates' })).toBeDefined();
        expect(screen.getByRole('navigation', { name: 'Email templates' })).toBeDefined();
        release();
        expect(await screen.findByText('No email templates yet')).toBeDefined();
      },
    );
  });

  it('displays template fields, inherited ownership, and switches selection across templates', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { organizationId } = actor;

    const ownedFirst = await buildTemplateRow(
      {
        name: 'Welcome email',
        slug: 'welcome',
        locale: 'en',
        kind: 'activity',
        subject: 'Welcome aboard',
        mjml: '<mjml><mj-body><mj-text>Welcome</mj-text></mj-body></mjml>',
        componentSlugs: ['header', 'footer'],
        inheritToSpaces: true,
        ownerModel: 'Organization',
        organizationId,
      },
      { missingComponentSlugs: ['footer'] },
    );
    const ownedSecond = await buildTemplateRow({
      name: 'Billing notice',
      slug: 'billing',
      locale: 'fr',
      kind: 'marketing',
      subject: 'Invoice ready',
      mjml: '<mjml><mj-body><mj-text>Invoice</mj-text></mj-body></mjml>',
      inheritToSpaces: false,
      ownerModel: 'Organization',
      organizationId,
    });
    const inherited = await buildTemplateRow({
      name: 'System reset',
      slug: 'reset',
      locale: 'en',
      kind: 'system',
      subject: 'Reset password',
      mjml: '<mjml><mj-body><mj-text>Reset</mj-text></mj-body></mjml>',
      ownerModel: 'default',
    });

    await withPage(
      <EmailTemplatesPage />,
      {
        actor,
        path: `/communications/emails/templates?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailTemplates`]: () =>
            jsonResponse<OrganizationReadManyEmailTemplatesResponse>(
              paginatedBody([inherited, ownedFirst, ownedSecond], { pageSize: 10 }),
            ),
        },
      },
      async () => {
        expect(await screen.findByRole('heading', { name: 'Welcome email' })).toBeDefined();
        expect(screen.getByText('welcome')).toBeDefined();
        expect(screen.getByText('activity')).toBeDefined();
        expect(screen.getByText('Inherited by spaces')).toBeDefined();
        expect(screen.getByText('Welcome aboard')).toBeDefined();
        expect(screen.getByText('Components: header, footer')).toBeDefined();
        expect(screen.getByText('Missing components: footer')).toBeDefined();
        expect(screen.queryByText('Read only')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /Billing notice/ }));
        expect(await screen.findByRole('heading', { name: 'Billing notice' })).toBeDefined();
        expect(screen.getByText('billing')).toBeDefined();
        expect(screen.getByText('Organization only')).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: /System reset/ }));
        expect(await screen.findByRole('heading', { name: 'System reset' })).toBeDefined();
        expect(screen.getByText('Read only')).toBeDefined();
        expect(screen.getByText('Inherited · default')).toBeDefined();
        expect(screen.getByText('system')).toBeDefined();
      },
    );
  });

  it('stacks the template list horizontally below xl and marks templates read-only for viewers', async () => {
    matchMediaSpy = mockViewportWidth(900);
    const actor = await buildActorInSpace({ organization: 'viewer' });
    const { organizationId } = actor;

    const template = await buildTemplateRow({
      name: 'Viewer template',
      slug: 'viewer',
      subject: 'Viewer subject',
      ownerModel: 'Organization',
      organizationId,
    });

    await withPage(
      <EmailTemplatesPage />,
      {
        actor,
        path: `/communications/emails/templates?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailTemplates`]: () =>
            jsonResponse<OrganizationReadManyEmailTemplatesResponse>(
              paginatedBody([template], { pageSize: 10 }),
            ),
        },
      },
      async () => {
        expect(await screen.findByRole('heading', { name: 'Viewer template' })).toBeDefined();
        expect(screen.getByText('Read only')).toBeDefined();
        expect(screen.getByRole('navigation', { name: 'Email templates' }).className).toContain(
          'flex-row',
        );
      },
    );
  });

  it('recomputes user-context ownership when auth.user changes without changing tenant.context', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { entity: otherUserEntity } = await buildUser({ emailVerified: true });
    const otherUser = otherUserEntity.__serialize();

    const firstTemplate = await buildTemplateRow({
      name: 'First user template',
      slug: 'first-user',
      ownerModel: 'User',
      userId: actor.me.id,
    });
    const secondTemplate = await buildTemplateRow({
      name: 'Spoofed user template',
      slug: 'second-user',
      ownerModel: 'User',
      userId: otherUser.id,
    });

    let activeRows: TemplateRow[] = [firstTemplate];

    await withPage(
      <EmailTemplatesPage />,
      {
        actor,
        path: '/communications/emails/templates',
        routes: {
          'GET /api/v1/me/emailTemplates': () =>
            jsonResponse<MeReadManyEmailTemplatesResponse>(
              paginatedBody(activeRows, { pageSize: 10 }),
            ),
        },
      },
      async () => {
        expect(await screen.findByRole('heading', { name: 'First user template' })).toBeDefined();
        expect(screen.queryByText(/Inherited/)).toBeNull();

        activeRows = [secondTemplate];
        act(() => {
          useAppStore.setState((state) => ({
            auth: { ...state.auth, user: otherUser },
          }));
        });
        await act(async () => {
          await useAppStore.getState().queryClient?.invalidateQueries();
        });

        expect(await screen.findByRole('heading', { name: 'Spoofed user template' })).toBeDefined();
        expect(screen.queryByText(/Inherited/)).toBeNull();
      },
    );
  });
});
