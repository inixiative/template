/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui
 */
import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { buildEmailComponent } from '@template/db/test';
import type { OrganizationReadManyEmailComponentsResponse } from '@template/sdk';
import { EmailComponentsPage } from '@template/ui/pages/EmailComponentsPage';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen } from '@testing-library/react';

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

  it('displays owned and inherited components with slug, expectations, and nested component refs', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { organizationId } = actor;

    const orgHeader = await buildComponentRow(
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

    await withPage(
      <EmailComponentsPage />,
      {
        actor,
        path: `/communications/emails/components?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailComponents`]: () =>
            jsonResponse<OrganizationReadManyEmailComponentsResponse>(
              paginatedBody([defaultFooter, orgHeader], { pageSize: 10 }),
            ),
        },
      },
      async () => {
        expect(await screen.findByRole('heading', { name: 'brand-header' })).toBeDefined();
        expect(screen.getByText('Inherited by spaces')).toBeDefined();
        expect(screen.getByText('Components: logo')).toBeDefined();
        expect(screen.getByText('Missing components: logo')).toBeDefined();
        expect(screen.getByText('Expected variables: sender.name, recipient.email')).toBeDefined();
        expect(screen.queryByText('Read only')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /system-footer/ }));
        expect(await screen.findByRole('heading', { name: 'system-footer' })).toBeDefined();
        expect(screen.getByText('Read only')).toBeDefined();
        expect(screen.getByText('Inherited · default')).toBeDefined();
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
});
