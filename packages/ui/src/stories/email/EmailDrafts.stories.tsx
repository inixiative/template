/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { EmailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor';
import { emailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor.localization';
import { Badge } from '@template/ui/components/primitives/Badge';
import { Button } from '@template/ui/components/primitives/Button';
import { Card } from '@template/ui/components/primitives/Card';
import type {
  EmailTemplateEditorProps,
  EmailTemplateFields,
} from '@template/ui/hooks/email/useEmailTemplateEditor';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { makeEditorDrafts } from '@template/ui/store/editors/makeEditorDrafts';
import { useState } from 'react';
import { useStore } from 'zustand';

const sourceFor = (recipientFields: string[]): RuleBuilderSource => ({
  mapName: 'email',
  model: 'Email',
  maps: {
    email: {
      models: {
        Email: {
          fields: {
            recipient: { kind: 'object', type: 'Recipient' },
            data: { kind: 'object', type: 'Data' },
          },
        },
        Recipient: {
          fields: {
            name: { kind: 'scalar', type: 'String' },
            email: { kind: 'scalar', type: 'String' },
          },
        },
        Data: { fields: { name: { kind: 'scalar', type: 'String' } } },
      },
    },
  },
  narrowing: {
    root: { relations: { recipient: { picks: recipientFields }, data: { picks: ['name'] } } },
  },
});

const decoration: Decoration = {
  facets: [],
  labels: { paths: { recipient: { label: 'Recipient' }, data: { label: 'Data' } } },
};

const body = (greeting: string, text: string) => `<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-text>${greeting}</mj-text>
        <mj-text>${text}</mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`;

const templates = [
  {
    id: 'welcome',
    name: 'Welcome',
    subject: 'Welcome to the team',
    mjml: body('Hello there', 'Your workspace is ready.').replaceAll('\n', '\r\n'),
    source: sourceFor(['name', 'email']),
  },
  {
    id: 'weekly-digest',
    name: 'Weekly digest',
    subject: 'Your weekly digest',
    mjml: body('This week', 'Catch up on your latest projects.'),
    source: sourceFor(['email']),
  },
];

const DraftBadge = ({ drafts, id }: { drafts: EmailTemplateEditorProps['drafts']; id: string }) => {
  const dirty = useStore(drafts.store, (state) => state.has(id));
  const copy = useLocalization(emailTemplateEditor);
  return dirty ? <Badge tone="warning">{copy.draft}</Badge> : null;
};

export const EmailDrafts = () => {
  const [drafts] = useState(() => makeEditorDrafts<EmailTemplateFields>());
  const [rows, setRows] = useState(templates);
  const [selected, select] = useState(templates[0].id);
  const [pending, setPending] = useState<Record<string, () => void>>({});
  const template = rows.find((row) => row.id === selected);
  if (!template) return null;
  const save: EmailTemplateEditorProps['save'] = async (id, changes) => {
    const response = Promise.withResolvers<void>();
    setPending((current) => ({ ...current, [id]: response.resolve }));
    await response.promise;
    setPending(({ [id]: _, ...rest }) => rest);
    const updated = { ...template, ...changes };
    setRows((current) => current.map((row) => (row.id === id ? updated : row)));
    return updated;
  };

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Email templates</h1>
        <p className="text-sm text-muted-foreground">
          Switch templates to keep editing. Unsaved edits stay here until you leave this story.
        </p>
      </header>
      <Card className="grid min-w-0 md:grid-cols-[16rem_minmax(0,1fr)]">
        <nav
          aria-label="Email templates"
          className="space-y-1 border-b bg-muted/30 p-3 md:border-b-0 md:border-r"
        >
          {rows.map((row) => (
            <Button
              key={row.id}
              variant={selected === row.id ? 'secondary' : 'ghost'}
              aria-label={row.name}
              aria-current={selected === row.id ? 'page' : undefined}
              aria-describedby={`draft-${row.id}`}
              className="h-11 w-full justify-start gap-2.5 px-3"
              onClick={() => select(row.id)}
            >
              <Icon icon="lucide:mail" className="h-4 w-4 shrink-0" />
              <span className="mr-auto">{row.name}</span>
              <span id={`draft-${row.id}`}>
                <DraftBadge drafts={drafts} id={row.id} />
              </span>
            </Button>
          ))}
        </nav>
        <EmailTemplateEditor
          template={template}
          source={template.source}
          decoration={decoration}
          drafts={drafts}
          save={save}
        />
      </Card>
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <span>Preview only. Saves are simulated and no email is sent.</span>
        {pending[selected] && (
          <Button size="sm" variant="outline" onClick={() => pending[selected]()}>
            Complete save
          </Button>
        )}
      </div>
    </main>
  );
};
