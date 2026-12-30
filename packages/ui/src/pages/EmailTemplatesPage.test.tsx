/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui
 */
import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { buildEmailTemplate, buildUser } from '@template/db/test';
import type {
  EmailTemplateDeleteImpactResponse,
  EmailTemplatePreview,
  EmailTemplateReadResponse,
  MePreviewEmailTemplateResponse,
  MeReadManyEmailTemplatesResponse,
  OrganizationPreviewEmailTemplateResponse,
  OrganizationReadLensEmailTemplateResponse,
  OrganizationReadManyEmailTemplatesResponse,
  OrganizationUserPreviewEmailTemplateResponse,
  OrganizationUserReadLensEmailTemplateResponse,
  OrganizationUserReadManyEmailTemplatesResponse,
} from '@template/sdk';
import { EmailTemplatesPage } from '@template/ui/pages/EmailTemplatesPage';
import { useAppStore } from '@template/ui/store';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';

type TemplateRow = OrganizationReadManyEmailTemplatesResponse['data'][number];

const sampleLens: OrganizationReadLensEmailTemplateResponse['data'] = {
  source: {
    mapName: 'email',
    model: 'Email',
    maps: {
      email: {
        models: {
          Email: { fields: { recipient: { kind: 'object', type: 'User' } } },
          User: { fields: { name: { kind: 'scalar', type: 'String' } } },
        },
      },
    },
    narrowing: { root: { relations: { recipient: { picks: ['name'] } } } },
  },
  sourceValues: [],
  decoration: {
    facets: [],
    labels: { paths: { recipient: { label: 'Recipient' } } },
  },
};

const samplePreview = (
  body: { subject?: string; mjml?: string },
  findings: EmailTemplatePreview['findings'] = [],
): EmailTemplatePreview => ({
  html: `<html><body><p>${body.mjml ?? ''}</p></body></html>`,
  subject: body.subject ?? '',
  previewText: 'Rendered preview text',
  findings,
  summary: {
    errors: findings.filter((item) => item.severity === 'error').length,
    warnings: findings.filter((item) => item.severity === 'warning').length,
  },
});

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

  it('edits owned templates via useEditor, preserves unsaved drafts across switches, inserts variables, renders preview, and saves with undo preserved', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { organizationId } = actor;

    let ownedFirst = await buildTemplateRow(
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

    let patchBody: Record<string, unknown> | undefined;

    await withPage(
      <EmailTemplatesPage />,
      {
        actor,
        path: `/communications/emails/templates?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailTemplates`]: () =>
            jsonResponse<OrganizationReadManyEmailTemplatesResponse>(
              paginatedBody([ownedFirst, ownedSecond], { pageSize: 10 }),
            ),
          [`GET /api/v1/organization/${organizationId}/emailTemplate/readLens`]: () =>
            jsonResponse<OrganizationReadLensEmailTemplateResponse>({ data: sampleLens }),
          [`POST /api/v1/organization/${organizationId}/emailTemplates/preview`]: async (
            request,
          ) => {
            const body = (await request.json()) as { subject?: string; mjml?: string };
            return jsonResponse<OrganizationPreviewEmailTemplateResponse>({
              data: samplePreview(body, [
                { code: 'missing_component', severity: 'warning', message: 'footer missing' },
              ]),
            });
          },
          [`PATCH /api/v1/emailTemplate/${ownedFirst.id}`]: async (request) => {
            patchBody = (await request.json()) as Record<string, unknown>;
            ownedFirst = {
              ...ownedFirst,
              name: String(patchBody.name ?? ownedFirst.name),
              subject: String(patchBody.subject ?? ownedFirst.subject),
              mjml: String(patchBody.mjml ?? ownedFirst.mjml),
              inheritToSpaces:
                typeof patchBody.inheritToSpaces === 'boolean'
                  ? patchBody.inheritToSpaces
                  : ownedFirst.inheritToSpaces,
            };
            return jsonResponse<EmailTemplateReadResponse>({ data: ownedFirst });
          },
        },
      },
      async () => {
        expect(await screen.findByRole('heading', { name: 'Welcome email' })).toBeDefined();
        expect(screen.getByText('Components: header, footer')).toBeDefined();
        expect(screen.getByText('Missing components: footer')).toBeDefined();

        // Wait for preview + preflight findings
        expect(await screen.findByText('Rendered preview text')).toBeDefined();
        expect(screen.getByText(/footer missing/)).toBeDefined();

        // Insert a variable into Subject via EmailVariablePicker
        const subjectInput = screen.getByLabelText('Subject') as HTMLInputElement;
        fireEvent.focus(subjectInput);
        subjectInput.setSelectionRange(subjectInput.value.length, subjectInput.value.length);
        const picker = await screen.findByRole('combobox', { name: 'Insert variable' });
        await act(async () => {
          fireEvent.click(picker);
        });
        fireEvent.click(await screen.findByText('Recipient → name'));
        expect(subjectInput.value).toBe('Welcome aboard{{recipient.name}}');

        // Switch to Billing notice and back: draft persists in useAppStore.editors
        fireEvent.click(screen.getByRole('button', { name: /Billing notice/ }));
        expect(await screen.findByRole('heading', { name: 'Billing notice' })).toBeDefined();
        const inheritCheckbox = screen.getByLabelText(
          'Allow spaces to inherit this template',
        ) as HTMLInputElement;
        expect(inheritCheckbox.checked).toBe(false);

        fireEvent.click(screen.getByRole('button', { name: /Welcome email/ }));
        expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe(
          'Welcome aboard{{recipient.name}}',
        );

        // Save PATCH, then verify Undo still steps back past save
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));
        await waitFor(() => expect(patchBody?.subject).toBe('Welcome aboard{{recipient.name}}'));
        await waitFor(() =>
          expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
            true,
          ),
        );

        fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
        expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('Welcome aboard');
        expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
          false,
        );
      },
    );
  });

  it('creates new templates, customizes inherited templates as overrides, and deletes with deleteImpact confirmation', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { organizationId } = actor;

    const inherited = await buildTemplateRow({
      name: 'System reset',
      slug: 'reset',
      locale: 'en',
      kind: 'system',
      subject: 'Reset password',
      mjml: '<mjml><mj-body><mj-text>Reset</mj-text></mj-body></mjml>',
      ownerModel: 'default',
    });

    const createdOverride = await buildTemplateRow({
      name: 'System reset',
      slug: 'reset',
      locale: 'en',
      kind: 'system',
      subject: 'Org reset password',
      mjml: '<mjml><mj-body><mj-text>Reset</mj-text></mj-body></mjml>',
      ownerModel: 'Organization',
      organizationId,
    });
    const createdFresh = await buildTemplateRow({
      name: 'Launch note',
      slug: 'launch-note',
      locale: 'en',
      kind: 'activity',
      subject: 'We launched',
      mjml: '<mjml><mj-body><mj-text>Hello!</mj-text></mj-body></mjml>',
      ownerModel: 'Organization',
      organizationId,
    });

    let rows: TemplateRow[] = [inherited];
    const createdBodies: Record<string, unknown>[] = [];
    let deletedId: string | null = null;

    await withPage(
      <EmailTemplatesPage />,
      {
        actor,
        path: `/communications/emails/templates?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailTemplates`]: () =>
            jsonResponse<OrganizationReadManyEmailTemplatesResponse>(
              paginatedBody(rows, { pageSize: 10 }),
            ),
          [`GET /api/v1/organization/${organizationId}/emailTemplate/readLens`]: () =>
            jsonResponse<OrganizationReadLensEmailTemplateResponse>({ data: sampleLens }),
          [`POST /api/v1/organization/${organizationId}/emailTemplates/preview`]: async (request) =>
            jsonResponse<OrganizationPreviewEmailTemplateResponse>({
              data: samplePreview((await request.json()) as { subject?: string }),
            }),
          [`POST /api/v1/organization/${organizationId}/emailTemplates`]: async (request) => {
            const body = (await request.json()) as Record<string, unknown>;
            createdBodies.push(body);
            const created = createdBodies.length === 1 ? createdOverride : createdFresh;
            rows = [...rows, created];
            return jsonResponse<EmailTemplateReadResponse>({ data: created });
          },
          [`GET /api/v1/emailTemplate/${createdFresh.id}/deleteImpact`]: () =>
            jsonResponse<{ data: EmailTemplateDeleteImpactResponse }>({
              data: { overrideTemplateCount: 2 },
            }),
          [`DELETE /api/v1/emailTemplate/${createdFresh.id}`]: () => {
            deletedId = createdFresh.id;
            rows = rows.filter((row) => row.id !== deletedId);
            return new Response(null, { status: 204 });
          },
        },
      },
      async () => {
        // Inherited template starts read-only with a Customize button
        expect(await screen.findByRole('heading', { name: 'System reset' })).toBeDefined();
        expect(screen.getByText('Read only')).toBeDefined();
        expect(screen.getByText('Inherited · default')).toBeDefined();

        // Customize override: omits `kind` on POST (backend inherits kind from parent)
        fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
        fireEvent.change(screen.getByLabelText('Subject'), {
          target: { value: 'Org reset password' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save override' }));
        await waitFor(() => expect(createdBodies).toHaveLength(1));
        expect(createdBodies[0]).toMatchObject({
          slug: 'reset',
          locale: 'en',
          subject: 'Org reset password',
        });
        expect(createdBodies[0]?.kind).toBeUndefined();

        // Create a brand new template via New template button
        fireEvent.click(screen.getByRole('button', { name: 'New template' }));
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Launch note' } });
        fireEvent.change(screen.getByLabelText('Slug'), { target: { value: 'launch-note' } });
        fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'We launched' } });
        fireEvent.click(screen.getByRole('button', { name: 'Create template' }));
        await waitFor(() => expect(createdBodies).toHaveLength(2));
        expect(createdBodies[1]).toMatchObject({
          name: 'Launch note',
          slug: 'launch-note',
          kind: 'activity',
          subject: 'We launched',
        });

        // Newly created owned row is selected and can be deleted with deleteImpact confirmation
        expect(await screen.findByRole('heading', { name: 'Launch note' })).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        expect(
          await screen.findByText('2 child workspace override(s) inherit from this template.'),
        ).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Delete template' }));
        await waitFor(() => expect(deletedId).not.toBeNull());
      },
    );
  });

  it('surfaces an error and refuses to open the delete confirmation when deleteImpact fails', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { organizationId } = actor;

    const template = await buildTemplateRow({
      name: 'Critical notice',
      slug: 'critical-notice',
      subject: 'Critical',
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
          [`GET /api/v1/organization/${organizationId}/emailTemplate/readLens`]: () =>
            jsonResponse<OrganizationReadLensEmailTemplateResponse>({ data: sampleLens }),
          [`POST /api/v1/organization/${organizationId}/emailTemplates/preview`]: async (request) =>
            jsonResponse<OrganizationPreviewEmailTemplateResponse>({
              data: samplePreview((await request.json()) as { subject?: string }),
            }),
          [`GET /api/v1/emailTemplate/${template.id}/deleteImpact`]: () =>
            jsonResponse<{ error: string }>({ error: 'Impact check unavailable' }, 500),
        },
      },
      async () => {
        expect(await screen.findByRole('heading', { name: 'Critical notice' })).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        await waitFor(() => expect(screen.getByRole('alert')).toBeDefined());
        expect(screen.queryByRole('button', { name: 'Delete template' })).toBeNull();
      },
    );
  });

  it('stacks the template list horizontally below xl, marks templates read-only for viewers, and skips preview/lens requests', async () => {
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
        expect(screen.queryByRole('button', { name: 'New template' })).toBeNull();
        expect(screen.queryByLabelText('Preview')).toBeNull();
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
          'GET /api/v1/me/emailTemplate/readLens': () =>
            jsonResponse<OrganizationReadLensEmailTemplateResponse>({ data: sampleLens }),
          'POST /api/v1/me/emailTemplates/preview': async (request) =>
            jsonResponse<MePreviewEmailTemplateResponse>({
              data: samplePreview((await request.json()) as { subject?: string }),
            }),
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

  it('does not open a zombie delete dialog if the user switches templates while deleteImpact is pending', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { organizationId } = actor;

    const first = await buildTemplateRow({
      name: 'First template',
      slug: 'first',
      ownerModel: 'Organization',
      organizationId,
    });
    const second = await buildTemplateRow({
      name: 'Second template',
      slug: 'second',
      ownerModel: 'Organization',
      organizationId,
    });

    let resolveImpact!: () => void;
    const impactGate = new Promise<void>((resolve) => {
      resolveImpact = resolve;
    });

    await withPage(
      <EmailTemplatesPage />,
      {
        actor,
        path: `/communications/emails/templates?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailTemplates`]: () =>
            jsonResponse<OrganizationReadManyEmailTemplatesResponse>(
              paginatedBody([first, second], { pageSize: 10 }),
            ),
          [`GET /api/v1/organization/${organizationId}/emailTemplate/readLens`]: () =>
            jsonResponse<OrganizationReadLensEmailTemplateResponse>({ data: sampleLens }),
          [`POST /api/v1/organization/${organizationId}/emailTemplates/preview`]: async (request) =>
            jsonResponse<OrganizationPreviewEmailTemplateResponse>({
              data: samplePreview((await request.json()) as { subject?: string }),
            }),
          [`GET /api/v1/emailTemplate/${first.id}/deleteImpact`]: async () => {
            await impactGate;
            return jsonResponse<{ data: EmailTemplateDeleteImpactResponse }>({
              data: { overrideTemplateCount: 0 },
            });
          },
        },
      },
      async () => {
        expect(await screen.findByRole('heading', { name: 'First template' })).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        fireEvent.click(screen.getByRole('button', { name: /Second template/ }));
        expect(await screen.findByRole('heading', { name: 'Second template' })).toBeDefined();
        await act(async () => {
          resolveImpact();
          await Promise.resolve();
        });
        expect(screen.queryByRole('alertdialog')).toBeNull();
      },
    );
  });

  it('disables create inputs while saving and waits for the list refetch before switching selection on create and delete', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { organizationId } = actor;

    const existing = await buildTemplateRow({
      name: 'Existing template',
      slug: 'existing',
      subject: 'Existing subject',
      ownerModel: 'Organization',
      organizationId,
    });
    const createdFresh = await buildTemplateRow({
      name: 'Launch note',
      slug: 'launch-note',
      locale: 'en',
      kind: 'activity',
      subject: 'Initial subject',
      mjml: '<mjml>\n  <mj-body>\n    <mj-section>\n      <mj-column>\n        <mj-text>Hello!</mj-text>\n      </mj-column>\n    </mj-section>\n  </mj-body>\n</mjml>',
      inheritToSpaces: true,
      ownerModel: 'Organization',
      organizationId,
    });

    let rows: TemplateRow[] = [existing];
    let listRequests = 0;
    let releaseCreate!: () => void;
    const createGate = new Promise<void>((resolve) => {
      releaseCreate = resolve;
    });
    let releasePostCreateList!: () => void;
    const postCreateListGate = new Promise<void>((resolve) => {
      releasePostCreateList = resolve;
    });
    let releasePostDeleteList!: () => void;
    const postDeleteListGate = new Promise<void>((resolve) => {
      releasePostDeleteList = resolve;
    });

    await withPage(
      <EmailTemplatesPage />,
      {
        actor,
        path: `/communications/emails/templates?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailTemplates`]: async () => {
            listRequests += 1;
            if (listRequests === 2) await postCreateListGate;
            if (listRequests === 3) await postDeleteListGate;
            return jsonResponse<OrganizationReadManyEmailTemplatesResponse>(
              paginatedBody(rows, { pageSize: 10 }),
            );
          },
          [`GET /api/v1/organization/${organizationId}/emailTemplate/readLens`]: () =>
            jsonResponse<OrganizationReadLensEmailTemplateResponse>({ data: sampleLens }),
          [`POST /api/v1/organization/${organizationId}/emailTemplates/preview`]: async (request) =>
            jsonResponse<OrganizationPreviewEmailTemplateResponse>({
              data: samplePreview((await request.json()) as { subject?: string }),
            }),
          [`POST /api/v1/organization/${organizationId}/emailTemplates`]: async () => {
            await createGate;
            rows = [...rows, createdFresh];
            return jsonResponse<EmailTemplateReadResponse>({ data: createdFresh });
          },
          [`GET /api/v1/emailTemplate/${createdFresh.id}/deleteImpact`]: () =>
            jsonResponse<{ data: EmailTemplateDeleteImpactResponse }>({
              data: { overrideTemplateCount: 0 },
            }),
          [`DELETE /api/v1/emailTemplate/${createdFresh.id}`]: () => {
            rows = rows.filter((row) => row.id !== createdFresh.id);
            return new Response(null, { status: 204 });
          },
        },
      },
      async () => {
        try {
          expect(await screen.findByRole('heading', { name: 'Existing template' })).toBeDefined();

          fireEvent.click(screen.getByRole('button', { name: 'New template' }));
          fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Launch note' } });
          fireEvent.change(screen.getByLabelText('Slug'), { target: { value: 'launch-note' } });
          fireEvent.change(screen.getByLabelText('Subject'), {
            target: { value: 'Initial subject' },
          });
          fireEvent.click(screen.getByRole('button', { name: 'Create template' }));

          // Form fieldset disables while POST is in flight
          await waitFor(() =>
            expect(screen.getByRole('button', { name: 'Saving…' })).toBeDefined(),
          );
          expect(screen.getByLabelText('Subject').closest('fieldset')?.disabled).toBe(true);

          // Release POST while post-create list refetch is held: does not flash Existing template
          releaseCreate();
          await waitFor(() => expect(listRequests).toBe(2));
          expect(screen.queryByRole('heading', { name: 'Existing template' })).toBeNull();

          // Release list refetch: switches directly to the newly created template
          releasePostCreateList();
          expect(await screen.findByRole('heading', { name: 'Launch note' })).toBeDefined();
          expect(screen.getByLabelText('Subject').closest('fieldset')?.disabled).toBe(false);

          // Delete waits for list refetch before dropping selection, then switches cleanly
          fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
          fireEvent.click(await screen.findByRole('button', { name: 'Delete template' }));
          await waitFor(() => expect(listRequests).toBe(3));
          releasePostDeleteList();
          expect(await screen.findByRole('heading', { name: 'Existing template' })).toBeDefined();
          expect(screen.queryByRole('button', { name: /Launch note/ })).toBeNull();
        } finally {
          releaseCreate();
          releasePostCreateList();
          releasePostDeleteList();
        }
      },
    );
  });

  it('splits tenant and member templates via TenantOwnerTabs and lets a member author in Yours in <Tenant>', async () => {
    matchMediaSpy = mockViewportWidth(1440);
    const actor = await buildActorInSpace({ organization: 'member' });
    const { organizationId } = actor;
    const organizationUserId = actor.me.organizationUsers[0].id;

    const orgTemplate = await buildTemplateRow({
      name: 'Org Broadcast',
      slug: 'org-broadcast',
      subject: 'Org subject',
      ownerModel: 'Organization',
      organizationId,
    });
    const memberTemplate = await buildTemplateRow({
      name: 'Member Note',
      slug: 'member-note',
      subject: 'Member subject',
      ownerModel: 'OrganizationUser',
      organizationId,
      userId: actor.me.id,
    });
    let createdMemberPayload: Record<string, unknown> | null = null;
    let memberRows: TemplateRow[] = [memberTemplate];

    await withPage(
      <EmailTemplatesPage />,
      {
        actor,
        path: `/communications/emails/templates?org=${organizationId}`,
        routes: {
          [`GET /api/v1/organization/${organizationId}/emailTemplates`]: () =>
            jsonResponse<OrganizationReadManyEmailTemplatesResponse>(
              paginatedBody([orgTemplate], { pageSize: 10 }),
            ),
          [`GET /api/v1/organizationUser/${organizationUserId}/emailTemplates`]: () =>
            jsonResponse<OrganizationUserReadManyEmailTemplatesResponse>(
              paginatedBody(memberRows, { pageSize: 10 }),
            ),
          [`GET /api/v1/organizationUser/${organizationUserId}/emailTemplate/readLens`]: () =>
            jsonResponse<OrganizationUserReadLensEmailTemplateResponse>({ data: sampleLens }),
          [`POST /api/v1/organizationUser/${organizationUserId}/emailTemplates/preview`]: async (
            request,
          ) =>
            jsonResponse<OrganizationUserPreviewEmailTemplateResponse>({
              data: samplePreview((await request.json()) as { subject?: string }),
            }),
          [`POST /api/v1/organizationUser/${organizationUserId}/emailTemplates`]: async (
            request,
          ) => {
            createdMemberPayload = (await request.json()) as Record<string, unknown>;
            const created = await buildTemplateRow({
              name: String(createdMemberPayload.name),
              slug: String(createdMemberPayload.slug),
              subject: String(createdMemberPayload.subject ?? ''),
              ownerModel: 'OrganizationUser',
              organizationId,
              userId: actor.me.id,
            });
            memberRows = [...memberRows, created];
            return jsonResponse<EmailTemplateReadResponse>({ data: created });
          },
        },
      },
      async () => {
        expect(await screen.findByRole('heading', { name: 'Org Broadcast' })).toBeDefined();
        expect(screen.queryByRole('button', { name: 'New template' })).toBeNull();

        fireEvent.click(screen.getByRole('tab', { name: /Yours in/ }));
        expect(await screen.findByRole('heading', { name: 'Member Note' })).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: 'New template' }));
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Personal Intro' } });
        fireEvent.change(screen.getByLabelText('Slug'), { target: { value: 'personal-intro' } });
        fireEvent.click(screen.getByRole('button', { name: 'Create template' }));

        await waitFor(() => expect(createdMemberPayload).not.toBeNull());
        expect(createdMemberPayload).toMatchObject({
          name: 'Personal Intro',
          slug: 'personal-intro',
        });
      },
    );
  });
});
