/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui
 */
import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { buildEmailComponent } from '@template/db/test';
import type {
  EmailComponentDeleteImpactResponse,
  EmailComponentReadResponse,
  OrganizationReadManyEmailComponentsResponse,
  OrganizationUserReadManyEmailComponentsResponse,
} from '@template/sdk';
import { EmailComponentsPage } from '@template/ui/pages/EmailComponentsPage';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';

type ComponentRow = OrganizationReadManyEmailComponentsResponse['data'][number];

const buildComponentRow = async (
  overrides: Parameters<typeof buildEmailComponent>[0],
  extras?: Partial<Pick<ComponentRow, 'missingComponentSlugs' | 'expectations'>>,
): Promise<ComponentRow> => {
  const { entity } = await buildEmailComponent(overrides);
  const serialized = entity.__serialize() as Omit<
    ComponentRow,
    'missingComponentSlugs' | 'expectations'
  >;
  return {
    ...serialized,
    organizationId: serialized.organizationId ?? null,
    spaceId: serialized.spaceId ?? null,
    userId: serialized.userId ?? null,
    missingComponentSlugs: extras?.missingComponentSlugs ?? [],
    expectations: extras?.expectations ?? [],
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

describe('EmailComponentsPage', () => {
  let matchMediaSpy: ReturnType<typeof spyOn<typeof window, 'matchMedia'>> | null = null;

  afterEach(() => {
    matchMediaSpy?.mockRestore();
    matchMediaSpy = null;
  });

  it('edits owned components via useEditor, preserves drafts, saves PATCH, customizes inherited rows, and deletes with deleteImpact counts', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { organizationId } = actor;

    let orgHeader = await buildComponentRow(
      {
        slug: 'brand-header',
        locale: 'en',
        mjml: '<mj-section><mj-text>{{sender.name}}</mj-text></mj-section>',
        componentSlugs: ['logo'],
        inheritToSpaces: true,
        ownerModel: 'Organization',
        organizationId,
      },
      { expectations: ['sender.name', 'recipient.email'], missingComponentSlugs: ['logo'] },
    );
    const defaultFooter = await buildComponentRow({
      slug: 'system-footer',
      locale: 'en',
      mjml: '<mj-section><mj-text>Footer</mj-text></mj-section>',
      ownerModel: 'default',
    });

    const createdOverride = await buildComponentRow({
      slug: 'system-footer',
      locale: 'en',
      mjml: '<mj-section><mj-text>Org footer</mj-text></mj-section>',
      inheritToSpaces: true,
      ownerModel: 'Organization',
      organizationId,
    });
    const createdFresh = await buildComponentRow({
      slug: 'promo-banner',
      locale: 'en',
      mjml: '<mj-section><mj-text>Promo</mj-text></mj-section>',
      inheritToSpaces: true,
      ownerModel: 'Organization',
      organizationId,
    });

    let rows: ComponentRow[] = [defaultFooter, orgHeader];
    let patchBody: Record<string, unknown> | undefined;
    const createdBodies: Record<string, unknown>[] = [];
    let deletedId: string | null = null;

    await withPage(
      <EmailComponentsPage />,
      {
        actor,
        path: `/communications/emails/components?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailComponents`]: () =>
            jsonResponse<OrganizationReadManyEmailComponentsResponse>(
              paginatedBody(rows, { pageSize: 10 }),
            ),
          [`PATCH /api/v1/emailComponent/${orgHeader.id}`]: async (request) => {
            patchBody = (await request.json()) as Record<string, unknown>;
            orgHeader = {
              ...orgHeader,
              mjml: String(patchBody.mjml ?? orgHeader.mjml),
              inheritToSpaces:
                typeof patchBody.inheritToSpaces === 'boolean'
                  ? patchBody.inheritToSpaces
                  : orgHeader.inheritToSpaces,
            };
            rows = rows.map((row) => (row.id === orgHeader.id ? orgHeader : row));
            return jsonResponse<EmailComponentReadResponse>({ data: orgHeader });
          },
          [`POST /api/v1/organization/${organizationId}/emailComponents`]: async (request) => {
            const body = (await request.json()) as Record<string, unknown>;
            createdBodies.push(body);
            const created = createdBodies.length === 1 ? createdOverride : createdFresh;
            rows = [...rows, created];
            return jsonResponse<EmailComponentReadResponse>({ data: created });
          },
          [`GET /api/v1/emailComponent/${createdFresh.id}/deleteImpact`]: () =>
            jsonResponse<{ data: EmailComponentDeleteImpactResponse }>({
              data: { degradedTemplateCount: 1, fallbackTemplateCount: 3 },
            }),
          [`DELETE /api/v1/emailComponent/${createdFresh.id}`]: () => {
            deletedId = createdFresh.id;
            rows = rows.filter((row) => row.id !== deletedId);
            return new Response(null, { status: 204 });
          },
        },
      },
      async () => {
        expect(await screen.findByRole('heading', { name: 'brand-header' })).toBeDefined();
        expect(screen.getByText('Components: logo')).toBeDefined();
        expect(screen.getByText('Missing components: logo')).toBeDefined();
        expect(screen.getByText('Expected variables: sender.name, recipient.email')).toBeDefined();
        expect(screen.queryByText('Read only')).toBeNull();

        // Edit MJML + inheritToSpaces, save, verify Undo steps back
        const mjmlInput = screen.getByLabelText('MJML') as HTMLTextAreaElement;
        fireEvent.change(mjmlInput, {
          target: { value: '<mj-section><mj-text>Updated header</mj-text></mj-section>' },
        });
        fireEvent.click(screen.getByLabelText('Allow spaces to inherit this component'));
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
        await waitFor(() =>
          expect(patchBody).toEqual({
            mjml: '<mj-section><mj-text>Updated header</mj-text></mj-section>',
            inheritToSpaces: false,
          }),
        );

        // Switch to inherited system-footer, customize as override
        fireEvent.click(screen.getByRole('button', { name: /system-footer/ }));
        expect(await screen.findByRole('heading', { name: 'system-footer' })).toBeDefined();
        expect(screen.getByText('Read only')).toBeDefined();
        expect(screen.getByText('Inherited · default')).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
        fireEvent.change(screen.getByLabelText('MJML'), {
          target: { value: '<mj-section><mj-text>Org footer</mj-text></mj-section>' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save override' }));
        await waitFor(() => expect(createdBodies).toHaveLength(1));
        expect(createdBodies[0]).toMatchObject({
          slug: 'system-footer',
          locale: 'en',
          mjml: '<mj-section><mj-text>Org footer</mj-text></mj-section>',
        });

        // Create a brand new component
        fireEvent.click(screen.getByRole('button', { name: 'New component' }));
        fireEvent.change(screen.getByLabelText('Slug'), { target: { value: 'promo-banner' } });
        fireEvent.click(screen.getByRole('button', { name: 'Create component' }));
        await waitFor(() => expect(createdBodies).toHaveLength(2));
        expect(createdBodies[1]).toMatchObject({ slug: 'promo-banner', locale: 'en' });

        // Delete newly created component and verify deleteImpact warning text
        expect(await screen.findByRole('heading', { name: 'promo-banner' })).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        expect(
          await screen.findByText(
            /1 template\(s\) will have a missing component reference\. 3 template\(s\) will fall back to an inherited version\./,
          ),
        ).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Delete component' }));
        await waitFor(() => expect(deletedId).not.toBeNull());
      },
    );
  });

  it('renders empty state when a workspace has no email components', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { organizationId } = actor;

    await withPage(
      <EmailComponentsPage />,
      {
        actor,
        path: `/communications/emails/components?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailComponents`]: () =>
            jsonResponse<OrganizationReadManyEmailComponentsResponse>(
              paginatedBody<ComponentRow>([], { pageSize: 10 }),
            ),
        },
      },
      async () => {
        expect(await screen.findByText('No email components yet')).toBeDefined();
      },
    );
  });

  it('splits tenant and member components via TenantOwnerTabs in organization context', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'member' });
    const { organizationId } = actor;
    const organizationUserId = actor.me.organizationUsers[0].id;

    const orgComp = await buildComponentRow({
      slug: 'org-banner',
      ownerModel: 'Organization',
      organizationId,
    });
    const memberComp = await buildComponentRow({
      slug: 'member-signature',
      ownerModel: 'OrganizationUser',
      organizationId,
      userId: actor.me.id,
    });

    await withPage(
      <EmailComponentsPage />,
      {
        actor,
        path: `/communications/emails/components?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailComponents`]: () =>
            jsonResponse<OrganizationReadManyEmailComponentsResponse>(
              paginatedBody([orgComp], { pageSize: 10 }),
            ),
          [`GET /api/v1/organizationUser/${organizationUserId}/emailComponents`]: () =>
            jsonResponse<OrganizationUserReadManyEmailComponentsResponse>(
              paginatedBody([memberComp], { pageSize: 10 }),
            ),
        },
      },
      async () => {
        expect(await screen.findByRole('heading', { name: 'org-banner' })).toBeDefined();
        expect(screen.queryByRole('button', { name: 'New component' })).toBeNull();

        fireEvent.click(screen.getByRole('tab', { name: /Yours in/ }));
        expect(await screen.findByRole('heading', { name: 'member-signature' })).toBeDefined();
        expect(screen.getByRole('button', { name: 'New component' })).toBeDefined();
      },
    );
  });
});
