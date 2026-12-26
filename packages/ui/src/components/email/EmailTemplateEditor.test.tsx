/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk, primitive:testFactories
 */
import { expect, test } from 'bun:test';
import type { RuleBuilderSource } from '@inixiative/rules-builder';
import { buildEmailTemplate } from '@template/db/test';
import { type EmailTemplateUpdateResponse, emailTemplateUpdate } from '@template/sdk';
import { EmailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor';
import type {
  EmailTemplateEditorProps,
  EmailTemplateFields,
} from '@template/ui/hooks/email/useEmailTemplateEditor';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { makeEditorDrafts } from '@template/ui/store/editors/makeEditorDrafts';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

const source: RuleBuilderSource = {
  mapName: 'email',
  model: 'Email',
  maps: {
    email: { models: { Email: { fields: { greeting: { kind: 'scalar', type: 'String' } } } } },
  },
};

test('Clear is local, a refused PATCH survives remount, and retry sends only the changed field', async () => {
  const actor = await buildActorInOrganization();
  const { entity } = await buildEmailTemplate({
    ownerModel: 'Organization',
    organizationId: actor.organizationId,
    userId: null,
    spaceId: null,
    missingComponentSlugs: [],
    deletedAt: null,
  });
  const original = entity.__serialize();
  const drafts = makeEditorDrafts<EmailTemplateFields>();
  const requests: unknown[] = [];

  const Host = () => {
    const [open, setOpen] = useState(true);
    const [template, setTemplate] = useState<EmailTemplateEditorProps['template']>(original);
    return (
      <>
        <button type="button" onClick={() => setOpen(!open)}>
          Toggle editor
        </button>
        {open && (
          <EmailTemplateEditor
            source={source}
            decoration={{ facets: [] }}
            drafts={drafts}
            template={template}
            save={async (id, body) => {
              const { data } = await apiMutation(emailTemplateUpdate<true>)({ path: { id }, body });
              setTemplate(data);
              return data;
            }}
          />
        )}
      </>
    );
  };

  await withPage(
    <Host />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`PATCH /api/v1/emailTemplate/${original.id}`]: async (request) => {
          requests.push(await request.json());
          if (requests.length === 1) return Response.json({ message: 'Invalid' }, { status: 422 });
          return jsonResponse<EmailTemplateUpdateResponse>({
            data: { ...original, subject: 'Accepted' },
          });
        },
      },
    },
    async () => {
      const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
      const subject = () => screen.getByLabelText<HTMLInputElement>('Subject');
      fireEvent.change(subject(), { target: { value: 'Temporary' } });
      click('Clear');
      expect(subject().value).toBe(original.subject);
      expect(requests).toEqual([]);
      fireEvent.change(subject(), { target: { value: 'Retry me' } });
      click('Save');
      await screen.findByRole('alert');
      click('Toggle editor');
      click('Toggle editor');
      expect(subject().value).toBe('Retry me');
      expect(screen.getByRole('alert')).toBeTruthy();
      click('Save');
      await waitFor(() => expect(subject().value).toBe('Accepted'));
      expect(requests).toEqual([{ subject: 'Retry me' }, { subject: 'Retry me' }]);
      expect(drafts.store.getState().size).toBe(0);
    },
  );
});
