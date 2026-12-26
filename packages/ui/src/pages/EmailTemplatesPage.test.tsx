/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses primitive:testFactories, primitive:sdk
 */
import { expect, test } from 'bun:test';
import { buildEmailTemplate } from '@template/db/test';
import type {
  EmailTemplateReadResponse,
  MePreviewEmailTemplateResponse,
  MeReadLensEmailTemplateResponse,
  MeReadManyEmailTemplatesResponse,
} from '@template/sdk';
import { EmailDraftsProvider } from '@template/ui/hooks/email/EmailDraftsProvider';
import { EmailTemplatesPage } from '@template/ui/pages/EmailTemplatesPage';
import { useAppStore } from '@template/ui/store';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

const template = async (organizationId: string | null, name: string) => {
  const { entity } = await buildEmailTemplate({
    ownerModel: organizationId ? 'Organization' : 'default',
    organizationId,
    userId: null,
    spaceId: null,
    name,
    slug: name.toLowerCase(),
    locale: 'en',
    kind: 'activity',
    subject: name,
    mjml: '<mjml/>',
    missingComponentSlugs: [],
    componentSlugs: [],
    deletedAt: null,
  });
  return entity.__serialize() satisfies EmailTemplateReadResponse['data'];
};

const preview = (subject: string) =>
  jsonResponse<MePreviewEmailTemplateResponse>({
    data: {
      subject,
      previewText: 'Inbox text',
      sampleDefaults: { recipient: { name: 'Sample Recipient', email: 'recipient@example.com' } },
      html: `<p>${subject}</p>`,
      findings: [],
      summary: { errors: 0, warnings: 0 },
    },
  });

const lens = () =>
  jsonResponse<MeReadLensEmailTemplateResponse>({
    data: {
      source: {
        mapName: 'email',
        model: 'Email',
        maps: {
          email: {
            models: { Email: { fields: { greeting: { kind: 'scalar', type: 'String' } } } },
          },
        },
      },
      sourceValues: [],
      decoration: { facets: [] },
    },
  });

const Host = () => {
  const [open, setOpen] = useState(true);
  return (
    <EmailDraftsProvider>
      <button type="button" onClick={() => setOpen(!open)}>
        Toggle page
      </button>
      {open && <EmailTemplatesPage />}
    </EmailDraftsProvider>
  );
};

const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const subject = () => screen.getByLabelText<HTMLInputElement>('Subject');
const change = (value: string) => fireEvent.change(subject(), { target: { value } });

test('owner drafts and badges survive a route change and never turn inherited rows into PATCH targets', async () => {
  const actor = await buildActorInOrganization();
  const path = `/api/v1/organization/${actor.organizationId}`;
  const rows = [
    await template(actor.organizationId, 'Welcome'),
    await template(actor.organizationId, 'Weekly'),
    await template(null, 'Default'),
  ];
  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`GET ${path}/emailTemplates`]: () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody(rows, { pageSize: 20 })),
        [`GET ${path}/emailTemplate/readLens`]: lens,
        [`POST ${path}/emailTemplates/preview`]: () => preview('Rendered'),
      },
    },
    async () => {
      await screen.findByText('Rendered');
      change('Unfinished welcome');
      click(/Weekly/);
      await screen.findByLabelText('Subject');
      change('Unfinished weekly');
      expect(screen.getAllByText('Draft')).toHaveLength(2);
      click(/Toggle page/);
      click(/Toggle page/);
      await screen.findByLabelText('Subject');
      expect(subject().value).toBe('Unfinished welcome');
      click(/Clear/);
      expect(screen.getAllByText('Draft')).toHaveLength(1);
      click(/Default/);
      await screen.findByText('Rendered');
      expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
      click(/Weekly/);
      await screen.findByLabelText('Subject');
      expect(subject().value).toBe('Unfinished weekly');
      act(() => useAppStore.getState().permissions.clear());
      expect(screen.queryByLabelText('Subject')).toBeNull();
      await act(async () => useAppStore.getState().permissions.installPermissionsForUser(actor.me));
      await screen.findByLabelText('Subject');
      expect(screen.queryByText('Draft')).toBeNull();
    },
  );
});

test('the preview uses the current unsaved fields and discards a response arriving after Clear', async () => {
  const actor = await buildActorInOrganization();
  const path = `/api/v1/organization/${actor.organizationId}`;
  const row = await template(actor.organizationId, 'Welcome');
  const requests: unknown[] = [];
  const delayed = Promise.withResolvers<Response>();
  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`GET ${path}/emailTemplates`]: () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody([row], { pageSize: 20 })),
        [`GET ${path}/emailTemplate/readLens`]: lens,
        [`POST ${path}/emailTemplates/preview`]: async (request) => {
          requests.push(await request.json());
          if (requests.length === 2) return delayed.promise;
          return preview(requests.length === 1 ? 'First' : 'Restored');
        },
      },
    },
    async () => {
      try {
        await screen.findByText('First');
        expect(screen.getByTitle('Email preview').getAttribute('sandbox')).toBe('');
        change('Forg');
        change('Forgotten');
        fireEvent.change(screen.getByLabelText('MJML body'), {
          target: { value: '<mjml>draft</mjml>' },
        });
        await waitFor(() => expect(requests).toHaveLength(2));
        expect(requests[1]).toEqual({
          subject: 'Forgotten',
          mjml: '<mjml>draft</mjml>',
          slug: 'welcome',
          locale: 'en',
          kind: 'activity',
        });
        click(/Clear/);
        await screen.findByText('Restored');
      } finally {
        delayed.resolve(preview('Forgotten'));
      }
      await act(async () => {
        await delayed.promise;
      });
      expect(screen.getByText('Restored')).toBeTruthy();
      expect(subject().value).toBe('Welcome');
      expect(requests).toHaveLength(3);
    },
  );
});

test('a member can read owned templates without any lens, preview or write requests', async () => {
  const actor = await buildActorInOrganization('member');
  const row = await template(actor.organizationId, 'Welcome');
  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`GET /api/v1/organization/${actor.organizationId}/emailTemplates`]: () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody([row], { pageSize: 20 })),
      },
    },
    async () => {
      await screen.findByText(row.mjml);
      expect(screen.queryByLabelText('Subject')).toBeNull();
      expect(screen.queryByTitle('Email preview')).toBeNull();
    },
  );
});

test('a space may edit its own row with an organization ancestor and preview the organization row read-only', async () => {
  const actor = await buildActorInSpace({ organization: 'owner', space: 'owner' });
  const parent = await template(actor.organizationId, 'Parent');
  const child = {
    ...(await template(actor.organizationId, 'Child')),
    ownerModel: 'Space' as const,
    spaceId: actor.spaceId,
  };
  const path = `/api/v1/space/${actor.spaceId}`;
  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}&space=${actor.spaceId}`,
      routes: {
        [`GET ${path}/emailTemplates`]: () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(
            paginatedBody([parent, child], { pageSize: 20 }),
          ),
        [`GET ${path}/emailTemplate/readLens`]: lens,
        [`POST ${path}/emailTemplates/preview`]: () => preview('Space render'),
      },
    },
    async () => {
      await screen.findByLabelText('Subject');
      expect(subject().value).toBe('Child');
      click(/Parent/);
      await screen.findByText('Space render');
      expect(screen.queryByLabelText('Subject')).toBeNull();
    },
  );
});

test('a failed live render keeps the raw markup, removes the old result and recovers on correction', async () => {
  const actor = await buildActorInOrganization();
  const row = await template(actor.organizationId, 'Welcome');
  const path = `/api/v1/organization/${actor.organizationId}`;
  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`GET ${path}/emailTemplates`]: () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody([row], { pageSize: 20 })),
        [`GET ${path}/emailTemplate/readLens`]: lens,
        [`POST ${path}/emailTemplates/preview`]: async (request) => {
          const { mjml } = await request.json();
          if (mjml === '<mj-') return Response.json({ message: 'Invalid markup' }, { status: 422 });
          return preview('Rendered');
        },
      },
    },
    async () => {
      await screen.findByText('Rendered');
      const body = screen.getByLabelText<HTMLTextAreaElement>('MJML body');
      fireEvent.change(body, { target: { value: '<mj-' } });
      await screen.findByText('Invalid markup');
      expect(body.value).toBe('<mj-');
      expect(screen.queryByTitle('Email preview')).toBeNull();
      fireEvent.change(body, { target: { value: row.mjml } });
      await screen.findByText('Rendered');
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByText('Draft')).toBeNull();
    },
  );
});

test('switching during a PATCH keeps later input and Clear restores the accepted subject', async () => {
  const actor = await buildActorInOrganization();
  const row = await template(actor.organizationId, 'Welcome');
  const rows = [row, await template(actor.organizationId, 'Weekly')];
  const path = `/api/v1/organization/${actor.organizationId}`;
  const delayed = Promise.withResolvers<Response>();
  const writes: unknown[] = [];
  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`GET ${path}/emailTemplates`]: () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody(rows, { pageSize: 20 })),
        [`GET ${path}/emailTemplate/readLens`]: lens,
        [`POST ${path}/emailTemplates/preview`]: () => preview('Rendered'),
        [`PATCH /api/v1/emailTemplate/${row.id}`]: async (request) => {
          writes.push(await request.json());
          return delayed.promise;
        },
      },
    },
    async () => {
      await screen.findByLabelText('Subject');
      try {
        change('Submitted');
        click(/^Save$/);
        await waitFor(() => expect(writes).toEqual([{ subject: 'Submitted' }]));
        change('Newer');
        click(/Weekly/);
        await screen.findByLabelText('Subject');
        expect(subject().value).toBe('Weekly');
      } finally {
        rows[0] = { ...row, subject: 'Submitted' };
        delayed.resolve(jsonResponse<EmailTemplateReadResponse>({ data: rows[0] }));
      }
      click(/Welcome/);
      await screen.findByLabelText('Subject');
      await waitFor(() =>
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Clear' }).disabled).toBe(
          false,
        ),
      );
      expect(subject().value).toBe('Newer');
      click(/Clear/);
      expect(subject().value).toBe('Submitted');
    },
  );
});

test('a personal list cached for one actor cannot enter the next actor’s preview', async () => {
  const actor = await buildActor();
  const next = await buildActor();
  const first = {
    ...(await template(null, 'First')),
    ownerModel: 'User' as const,
    userId: actor.me.id,
  };
  const second = {
    ...(await template(null, 'Second')),
    ownerModel: 'User' as const,
    userId: next.me.id,
  };
  const sent: string[] = [];
  let active = first;
  await withPage(
    <Host />,
    {
      actor,
      path: '/',
      routes: {
        'GET /api/v1/me/emailTemplates': () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody([active], { pageSize: 20 })),
        'GET /api/v1/me/emailTemplate/readLens': lens,
        'POST /api/v1/me/emailTemplates/preview': async (request) => {
          const { subject } = await request.json();
          sent.push(subject);
          return preview(`Rendered ${subject}`);
        },
      },
    },
    async () => {
      await screen.findByText('Rendered First');
      change('Private edit');
      active = second;
      await act(async () => {
        useAppStore.setState((state) => ({ auth: { ...state.auth, user: next.me } }));
        await useAppStore.getState().permissions.installPermissionsForUser(next.me);
      });
      await waitFor(() => expect(sent.length).toBe(2));
      expect(sent).toEqual(['First', 'Second']);
      expect(screen.queryByText('Draft')).toBeNull();
      expect(subject().value).toBe('Second');
    },
  );
});

test('a background permissions check hides the picker and preview without moving the caret', async () => {
  const actor = await buildActorInOrganization();
  const row = await template(actor.organizationId, 'Welcome');
  const path = `/api/v1/organization/${actor.organizationId}`;
  const refreshed = Promise.withResolvers<Response>();
  let reads = 0;
  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`GET ${path}/emailTemplates`]: () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody([row], { pageSize: 20 })),
        [`GET ${path}/emailTemplate/readLens`]: () => (++reads === 1 ? lens() : refreshed.promise),
        [`POST ${path}/emailTemplates/preview`]: () => preview('Rendered'),
      },
    },
    async ({ queryClient }) => {
      await screen.findByText('Rendered');
      const body = screen.getByLabelText<HTMLTextAreaElement>('MJML body');
      body.focus();
      body.setSelectionRange(1, 4);
      const refresh = queryClient.invalidateQueries();
      try {
        await screen.findByText('Loading fields…');
        expect(screen.queryByTitle('Email preview')).toBeNull();
        expect(screen.queryByRole('combobox', { name: 'Insert field' })).toBeNull();
      } finally {
        refreshed.resolve(lens());
      }
      await refresh;
      await screen.findByText('Rendered');
      expect(document.activeElement === body).toBe(true);
      expect([body.selectionStart, body.selectionEnd]).toEqual([1, 4]);
    },
  );
});

const sampleLens = (includeName = true) =>
  jsonResponse<MeReadLensEmailTemplateResponse>({
    data: {
      source: {
        mapName: 'email',
        model: 'Email',
        maps: {
          email: {
            models: {
              Email: {
                fields: {
                  recipient: { kind: 'object', type: 'Recipient' },
                  data: { kind: 'scalar', type: 'Json' },
                  system: { kind: 'object', type: 'System' },
                },
              },
              Recipient: {
                fields: {
                  name: { kind: 'scalar', type: 'String' },
                  email: { kind: 'scalar', type: 'String' },
                },
              },
              System: { fields: { year: { kind: 'scalar', type: 'Int' } } },
            },
          },
        },
        narrowing: {
          root: {
            relations: {
              recipient: { picks: includeName ? ['name', 'email'] : ['email'] },
              system: { picks: ['year'] },
            },
          },
        },
      },
      sourceValues: [],
      decoration: {
        facets: [],
        labels: {
          paths: {
            recipient: { label: 'Recipient' },
            data: { label: 'Data' },
            system: { label: 'System' },
          },
        },
      },
    },
  });

const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const recipient = () => screen.getByLabelText<HTMLInputElement>('Recipient → name');
const enterName = (value: string) => fireEvent.change(recipient(), { target: { value } });

test('sample values follow one template across collapse and switches without entering a draft or PATCH', async () => {
  const actor = await buildActorInOrganization();
  const path = `/api/v1/organization/${actor.organizationId}`;
  const row = await template(actor.organizationId, 'Welcome');
  const rows = [row, await template(actor.organizationId, 'Weekly')];
  const writes: unknown[] = [];
  const samples: unknown[] = [];
  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`GET ${path}/emailTemplates`]: () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody(rows, { pageSize: 20 })),
        [`GET ${path}/emailTemplate/readLens`]: () => sampleLens(),
        [`POST ${path}/emailTemplates/preview`]: async (request) => {
          const { sampleData } = await request.json();
          samples.push(sampleData);
          return preview(sampleData ? 'Custom render' : 'Default render');
        },
        [`PATCH /api/v1/emailTemplate/${row.id}`]: async (request) => {
          writes.push(await request.json());
          rows[0] = { ...row, subject: 'Saved email' };
          return jsonResponse<EmailTemplateReadResponse>({ data: rows[0] });
        },
      },
    },
    async () => {
      await screen.findByText('Default render');
      tab('Sample data');
      expect(recipient().value).toBe('Sample Recipient');
      expect(screen.getByLabelText<HTMLInputElement>('System → year').disabled).toBe(true);
      enterName('Maya');
      expect(screen.queryByText('Draft')).toBeNull();
      click(/^Collapse preview$/);
      expect(screen.queryByRole('tabpanel', { name: 'Sample data' })).toBeNull();
      click(/^Open preview$/);
      expect(recipient().value).toBe('Maya');
      click(/Weekly/);
      await waitFor(() => expect(recipient().value).toBe('Sample Recipient'));
      enterName('Jo');
      click(/Welcome/);
      await waitFor(() => expect(recipient().value).toBe('Maya'));
      tab('Preview');
      await screen.findByText('Custom render');
      expect(samples.at(-1)).toEqual({ recipient: { name: 'Maya' } });
      change('Saved email');
      click(/^Save$/);
      await waitFor(() => expect(writes).toEqual([{ subject: 'Saved email' }]));
      tab('Sample data');
      expect(recipient().value).toBe('Maya');
      enterName('');
      await waitFor(() => expect(samples.at(-1)).toEqual({ recipient: { name: '' } }));
      click(/^Reset sample$/);
      expect(recipient().value).toBe('Sample Recipient');
      click(/Weekly/);
      await waitFor(() => expect(recipient().value).toBe('Jo'));
    },
  );
});

test('narrowing the lens discards old samples and invalid JSON never reaches the preview API', async () => {
  const actor = await buildActorInOrganization();
  const path = `/api/v1/organization/${actor.organizationId}`;
  const row = await template(actor.organizationId, 'Welcome');
  const samples: unknown[] = [];
  let includeName = true;
  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`GET ${path}/emailTemplates`]: () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody([row], { pageSize: 20 })),
        [`GET ${path}/emailTemplate/readLens`]: () => sampleLens(includeName),
        [`POST ${path}/emailTemplates/preview`]: async (request) => {
          const { sampleData } = await request.json();
          samples.push(sampleData);
          if (sampleData?.data?.unavailable)
            return Response.json({ message: 'Unavailable field' }, { status: 422 });
          return preview('Rendered');
        },
      },
    },
    async ({ queryClient }) => {
      await screen.findByText('Rendered');
      tab('Sample data');
      enterName('Maya');
      const data = screen.getByLabelText('Data');
      fireEvent.change(data, { target: { value: '[' } });
      expect(screen.getByRole('alert').textContent).toContain('Correct');
      click(/^Collapse preview$/);
      click(/^Open preview$/);
      await waitFor(() =>
        expect(screen.getByLabelText<HTMLInputElement>('Recipient → email').value).toBe(
          'recipient@example.com',
        ),
      );
      expect(screen.getByLabelText<HTMLTextAreaElement>('Data').value).toBe('[');
      tab('Preview');
      expect(screen.queryByTitle('Email preview')).toBeNull();
      tab('Sample data');
      fireEvent.change(screen.getByLabelText('Data'), { target: { value: '{"items":[]}' } });
      await waitFor(() =>
        expect(samples).toEqual([
          undefined,
          undefined,
          { recipient: { name: 'Maya' }, data: { items: [] } },
        ]),
      );
      fireEvent.change(screen.getByLabelText('Data'), {
        target: { value: '{"unavailable":true}' },
      });
      await screen.findByText('Unavailable field');
      expect(recipient().value).toBe('Maya');
      click(/^Reset sample$/);
      expect(recipient().value).toBe('Sample Recipient');
      expect(screen.queryByRole('alert')).toBeNull();
      enterName('Jo');
      await waitFor(() => expect(samples.at(-1)).toEqual({ recipient: { name: 'Jo' } }));
      includeName = false;
      await act(async () => {
        await queryClient.invalidateQueries();
      });
      await screen.findByLabelText('Recipient → email');
      expect(screen.queryByLabelText('Recipient → name')).toBeNull();
      await waitFor(() => expect(samples.at(-1)).toBeUndefined());
    },
  );
});

test('a late preview for a previous sample cannot replace a newer sample', async () => {
  const actor = await buildActorInOrganization();
  const path = `/api/v1/organization/${actor.organizationId}`;
  const row = await template(actor.organizationId, 'Welcome');
  const delayed = Promise.withResolvers<Response>();
  let started = false;
  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`GET ${path}/emailTemplates`]: () =>
          jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody([row], { pageSize: 20 })),
        [`GET ${path}/emailTemplate/readLens`]: () => sampleLens(),
        [`POST ${path}/emailTemplates/preview`]: async (request) => {
          const name = (await request.json()).sampleData?.recipient?.name;
          if (name !== 'Maya') return preview(name ?? 'Default render');
          started = true;
          return delayed.promise;
        },
      },
    },
    async () => {
      await screen.findByText('Default render');
      tab('Sample data');
      try {
        enterName('Maya');
        await waitFor(() => expect(started).toBe(true));
        enterName('Jo');
        tab('Preview');
        await screen.findByText('Jo');
      } finally {
        delayed.resolve(preview('Maya'));
      }
      await act(async () => {
        await delayed.promise;
      });
      expect(screen.queryByText('Maya')).toBeNull();
      expect(screen.getByText('Jo')).toBeDefined();
    },
  );
});

test('a compact screen opens the same sample editor on demand', async () => {
  const actor = await buildActorInOrganization();
  const path = `/api/v1/organization/${actor.organizationId}`;
  const row = await template(actor.organizationId, 'Welcome');
  const { happyDOM } = window as unknown as {
    happyDOM: { setInnerWidth: (width: number) => void };
  };
  const previous = window.innerWidth;
  happyDOM.setInnerWidth(390);
  try {
    await withPage(
      <Host />,
      {
        actor,
        path: `/?org=${actor.organizationId}`,
        routes: {
          [`GET ${path}/emailTemplates`]: () =>
            jsonResponse<MeReadManyEmailTemplatesResponse>(paginatedBody([row], { pageSize: 20 })),
          [`GET ${path}/emailTemplate/readLens`]: () => sampleLens(),
          [`POST ${path}/emailTemplates/preview`]: () => preview('Rendered'),
        },
      },
      async () => {
        await screen.findByLabelText('Subject');
        expect(screen.queryByRole('dialog')).toBeNull();
        click(/^Open preview$/);
        await screen.findByText('Rendered');
        tab('Sample data');
        enterName('Mobile');
        click(/^Close$/);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        click(/^Open preview$/);
        await waitFor(() => expect(recipient().value).toBe('Mobile'));
      },
    );
  } finally {
    happyDOM.setInnerWidth(previous);
  }
});
