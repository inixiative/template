/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:ui, primitive:store
 */
import { describe, expect, it } from 'bun:test';
import { buildInquiry, buildProject } from '@template/db/test';
import type {
  InquiryItem,
  ProjectReadResponse,
  SpaceSentManyInquiriesResponse,
} from '@template/sdk';
import { CreateProjectModal } from '@template/ui/components/projects/CreateProjectModal';
import { ProjectDetailsCard } from '@template/ui/components/projects/ProjectDetailsCard';
import { CreateIntegrationModal } from '@template/ui/components/settings/CreateIntegrationModal';
import { CreateTokenModal } from '@template/ui/components/settings/CreateTokenModal';
import { InviteUserModal } from '@template/ui/components/users/InviteUserModal';
import { DAY_MS } from '@template/ui/lib/expiry';
import { changeEntitlementsComponents } from '@template/ui/lib/inquiries/typeComponents/changeEntitlements';
import type { ProjectRecord } from '@template/ui/lib/projectContextQueries';
import { SpaceUpdateInquiryPage } from '@template/ui/pages/SpaceUpdateInquiryPage';
import {
  EDITOR_DRAFT,
  integrationDraftKey,
  inviteUserDraftKey,
  useAppStore,
} from '@template/ui/store';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

const ProjectModalHarness = ({
  ownerKey,
  onSubmit,
}: {
  ownerKey: string;
  onSubmit: (body: { name: string; description?: string | null }) => void;
}) => {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Reopen project modal
      </button>
      {open ? (
        <CreateProjectModal
          ownerKey={ownerKey}
          scopeLabel="Org"
          isPending={false}
          errorMessage={null}
          onClose={() => setOpen(false)}
          onSubmit={onSubmit}
        />
      ) : null}
    </>
  );
};

const MultiModalHarness = ({ ownerKey }: { ownerKey: string }) => {
  const [active, setActive] = useState<'slack' | 'custom' | 'token' | 'invite' | null>(null);
  const close = () => setActive(null);
  return (
    <>
      <button type="button" onClick={() => setActive('slack')}>
        Open Slack
      </button>
      <button type="button" onClick={() => setActive('custom')}>
        Open custom
      </button>
      <button type="button" onClick={() => setActive('token')}>
        Open token modal
      </button>
      <button type="button" onClick={() => setActive('invite')}>
        Open invite modal
      </button>
      {active === 'slack' || active === 'custom' ? (
        <CreateIntegrationModal
          draftKey={integrationDraftKey(ownerKey, active === 'slack' ? 'slack' : null)}
          provider={active === 'slack' ? 'slack' : null}
          isSaving={false}
          onClose={close}
          onSubmit={() => {
            useAppStore
              .getState()
              .editors.integration.remove(
                integrationDraftKey(ownerKey, active === 'slack' ? 'slack' : null),
              );
            close();
          }}
        />
      ) : null}
      {active === 'token' ? (
        <CreateTokenModal
          ownerKey={ownerKey}
          isSaving={false}
          onClose={close}
          onSubmit={() => {
            useAppStore.getState().editors.token.remove({ ownerKey, id: EDITOR_DRAFT });
            close();
          }}
        />
      ) : null}
      {active === 'invite' ? (
        <InviteUserModal
          draftKey={inviteUserDraftKey(ownerKey)}
          isSaving={false}
          onClose={close}
          onSubmit={() => {
            useAppStore.getState().editors.inquiry.remove(inviteUserDraftKey(ownerKey));
            close();
          }}
        />
      ) : null}
    </>
  );
};

const Remountable = ({ label, children }: { label: string; children: React.ReactNode }) => {
  const [mounted, setMounted] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setMounted((value) => !value)}>
        {label}
      </button>
      {mounted ? children : null}
    </>
  );
};

describe('EditorControls and useEditor adoption', () => {
  it('preserves modal drafts on Close, discards on footer Cancel, supports undo/redo, and clears on submit success', async () => {
    const actor = await buildActorInSpace({ organization: 'owner' });
    const submitted: { name: string; description?: string | null }[] = [];
    const ownerKey = `owner:Organization:organizationId:${actor.organizationId}`;

    await withPage(
      <ProjectModalHarness
        ownerKey={ownerKey}
        onSubmit={(body) => {
          submitted.push(body);
          useAppStore.getState().editors.project.remove({ ownerKey, id: EDITOR_DRAFT });
        }}
      />,
      { actor, path: `/projects?org=${actor.organizationId}`, routes: {} },
      async () => {
        fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'Core API' } });
        fireEvent.change(screen.getByLabelText('Description'), {
          target: { value: 'Main service' },
        });

        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(screen.queryByLabelText('Project name')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Reopen project modal' }));
        expect((screen.getByLabelText('Project name') as HTMLInputElement).value).toBe('Core API');
        expect((screen.getByLabelText('Description') as HTMLInputElement).value).toBe(
          'Main service',
        );

        fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
        expect((screen.getByLabelText('Project name') as HTMLInputElement).value).toBe('');
        fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
        expect((screen.getByLabelText('Project name') as HTMLInputElement).value).toBe('Core API');

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        fireEvent.click(screen.getByRole('button', { name: 'Reopen project modal' }));
        expect((screen.getByLabelText('Project name') as HTMLInputElement).value).toBe('');

        fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'Shipped' } });
        fireEvent.click(screen.getByRole('button', { name: 'Create project' }));
        expect(submitted).toEqual([{ name: 'Shipped', description: '' }]);
        expect((screen.getByLabelText('Project name') as HTMLInputElement).value).toBe('');
      },
    );
  });

  it('isolates CreateIntegrationModal drafts by provider and preserves CreateTokenModal & InviteUserModal drafts across close', async () => {
    const actor = await buildActorInSpace({ organization: 'owner' });
    const ownerKey = `owner:Organization:organizationId:${actor.organizationId}`;

    await withPage(
      <MultiModalHarness ownerKey={ownerKey} />,
      { actor, path: `/settings?org=${actor.organizationId}`, routes: {} },
      async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Open Slack' }));
        fireEvent.change(screen.getByLabelText('Integration name'), {
          target: { value: 'Org Slack' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        fireEvent.click(screen.getByRole('button', { name: 'Open custom' }));
        expect((screen.getByLabelText('Integration name') as HTMLInputElement).value).toBe('');
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        fireEvent.click(screen.getByRole('button', { name: 'Open Slack' }));
        expect((screen.getByLabelText('Integration name') as HTMLInputElement).value).toBe(
          'Org Slack',
        );
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        fireEvent.click(screen.getByRole('button', { name: 'Open token modal' }));
        fireEvent.change(screen.getByLabelText('Token Name'), { target: { value: 'Deploy key' } });
        fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'admin' } });
        fireEvent.change(screen.getByLabelText('Expires'), { target: { value: '30' } });
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        fireEvent.click(screen.getByRole('button', { name: 'Open token modal' }));
        expect((screen.getByLabelText('Token Name') as HTMLInputElement).value).toBe('Deploy key');
        expect((screen.getByLabelText('Role') as HTMLSelectElement).value).toBe('admin');
        expect((screen.getByLabelText('Expires') as HTMLSelectElement).value).toBe('30');
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        fireEvent.click(screen.getByRole('button', { name: 'Open invite modal' }));
        fireEvent.change(screen.getByLabelText('Email Address'), {
          target: { value: 'sam@example.com' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        fireEvent.click(screen.getByRole('button', { name: 'Open invite modal' }));
        expect((screen.getByLabelText('Email Address') as HTMLInputElement).value).toBe(
          'sam@example.com',
        );
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      },
    );
  });

  it('persists ProjectDetailsCard edits across remount and lets Undo step back past a saved PATCH', async () => {
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { entity } = await buildProject({
      name: 'Alpha',
      description: 'Original',
      ownerModel: 'Organization',
      organizationId: actor.organizationId,
    });
    const project = entity.__serialize() as unknown as ProjectRecord;
    let patchBody: { name?: string; description?: string | null } | null = null;

    await withPage(
      <Remountable label="Toggle details">
        <ProjectDetailsCard projectId={project.id} project={project} canManage />
      </Remountable>,
      {
        actor,
        path: `/projects/${project.id}?org=${actor.organizationId}`,
        routes: {
          [`PATCH /api/v1/project/${project.id}`]: async (request) => {
            patchBody = (await request.json()) as { name?: string; description?: string | null };
            return jsonResponse<ProjectReadResponse>({
              data: {
                ...project,
                name: patchBody.name ?? project.name,
                description:
                  patchBody.description !== undefined ? patchBody.description : project.description,
              } as ProjectReadResponse['data'],
            });
          },
        },
      },
      async () => {
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Alpha v2' } });
        fireEvent.click(screen.getByRole('button', { name: 'Toggle details' }));
        expect(screen.queryByLabelText('Name')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Toggle details' }));
        expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Alpha v2');

        fireEvent.click(screen.getByRole('button', { name: 'Save details' }));
        await waitFor(() =>
          expect(patchBody).toEqual({ name: 'Alpha v2', description: 'Original' }),
        );
        await waitFor(() =>
          expect(
            (screen.getByRole('button', { name: 'Save details' }) as HTMLButtonElement).disabled,
          ).toBe(true),
        );

        fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
        expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Alpha');
      },
    );
  });

  it('persists SpaceUpdateInquiryPage source drafts and ReviewPermissions target resolution drafts with party isolation', async () => {
    const actor = await buildActorInSpace({ organization: 'owner', space: 'owner' });
    const { entity: inquiryEntity } = await buildInquiry({
      type: 'changeEntitlements',
      sourceModel: 'Organization',
      sourceOrganizationId: actor.organizationId,
      targetModel: 'Organization',
      targetOrganizationId: actor.organizationId,
      content: {
        add: [
          {
            resource: 'Project',
            actions: ['read'],
            sourceModel: 'Organization',
            sourceId: actor.organizationId,
            sourcePath: 'projects',
          },
        ],
        remove: ['ent-1'],
      },
    });
    const inquiry = inquiryEntity.__serialize() as InquiryItem;
    const Review = changeEntitlementsComponents.target?.review;
    if (!Review) throw new Error('Expected changeEntitlements target review component');

    await withPage(
      <>
        <Remountable label="Toggle space update">
          <SpaceUpdateInquiryPage />
        </Remountable>
        <Remountable label="Toggle review">
          <Review inquiry={inquiry} onClose={() => {}} />
        </Remountable>
      </>,
      {
        actor,
        path: `/settings/update?org=${actor.organizationId}&space=${actor.spaceId}`,
        routes: {
          [`GET /api/v1/space/${actor.spaceId}/inquiries/sent`]: () =>
            jsonResponse<SpaceSentManyInquiriesResponse>(paginatedBody([], { pageSize: 10 })),
        },
      },
      async () => {
        const nameInput = await screen.findByLabelText('New name');
        fireEvent.change(nameInput, { target: { value: 'Renamed space' } });
        fireEvent.click(screen.getByRole('button', { name: 'Toggle space update' }));
        fireEvent.click(screen.getByRole('button', { name: 'Toggle space update' }));
        expect(((await screen.findByLabelText('New name')) as HTMLInputElement).value).toBe(
          'Renamed space',
        );

        const firstCheckbox = screen.getAllByRole('checkbox')[0] as HTMLInputElement | undefined;
        if (!firstCheckbox) throw new Error('Expected permission checkbox');
        expect(firstCheckbox.checked).toBe(true);
        fireEvent.click(firstCheckbox);
        expect((screen.getAllByRole('checkbox')[0] as HTMLInputElement).checked).toBe(false);

        fireEvent.click(screen.getByRole('button', { name: 'Toggle review' }));
        fireEvent.click(screen.getByRole('button', { name: 'Toggle review' }));
        expect((screen.getAllByRole('checkbox')[0] as HTMLInputElement).checked).toBe(false);

        const state = useAppStore.getState();
        const inquiryKeys = Object.keys(state.editors.inquiry.records);
        const resolutionKeys = Object.keys(state.editors.inquiryResolution.records);
        expect(inquiryKeys.some((key) => key.includes('"source"'))).toBe(true);
        expect(resolutionKeys.some((key) => key.includes('"target"'))).toBe(true);
      },
    );
  });

  it('reconciles ProjectDetailsCard markSaved even if unmounted while PATCH is in flight', async () => {
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { entity: projectEntity } = await buildProject({
      ownerModel: 'Organization',
      organizationId: actor.organizationId,
      name: 'Alpha',
      description: 'Original',
    });
    const project = projectEntity.__serialize() as ProjectRecord;
    let resolvePatch!: () => void;
    const patchGate = new Promise<void>((resolve) => {
      resolvePatch = resolve;
    });

    await withPage(
      <Remountable label="Toggle details">
        <ProjectDetailsCard projectId={project.id} project={project} canManage />
      </Remountable>,
      {
        actor,
        path: `/projects/${project.id}?org=${actor.organizationId}`,
        routes: {
          [`PATCH /api/v1/project/${project.id}`]: async (request) => {
            const body = (await request.json()) as { name?: string; description?: string | null };
            await patchGate;
            return jsonResponse<ProjectReadResponse>({
              data: {
                ...project,
                name: body.name ?? project.name,
                description:
                  body.description !== undefined ? body.description : project.description,
              } as ProjectReadResponse['data'],
            });
          },
        },
      },
      async () => {
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Alpha Saved' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save details' }));
        fireEvent.click(screen.getByRole('button', { name: 'Toggle details' }));
        expect(screen.queryByLabelText('Name')).toBeNull();
        resolvePatch();

        await waitFor(() => {
          const records = Object.values(useAppStore.getState().editors.project.records);
          expect(records.length).toBe(1);
          expect(records[0]?.isDirty).toBe(false);
        });
      },
    );
  });

  it('isolates CreateIntegrationModal drafts across families of the same owner and provider', async () => {
    const actor = await buildActorInSpace({ organization: 'owner' });
    const ownerKey = `owner:Organization:organizationId:${actor.organizationId}`;
    const submitted: Array<{ name: string; integrationFamilyId?: string }> = [];

    const FamilySwitchHarness = () => {
      const [familyId, setFamilyId] = useState<'fam-a' | 'fam-b'>('fam-a');
      const draftKey = integrationDraftKey(ownerKey, 'slack', familyId);
      return (
        <>
          <button type="button" onClick={() => setFamilyId('fam-b')}>
            Switch to Family B
          </button>
          <CreateIntegrationModal
            key={familyId}
            draftKey={draftKey}
            provider="slack"
            isSaving={false}
            onClose={() => {}}
            onSubmit={(data) => {
              submitted.push({
                name: data.name,
                integrationFamilyId: familyId,
              });
              useAppStore.getState().editors.integration.remove(draftKey);
            }}
          />
        </>
      );
    };

    await withPage(
      <FamilySwitchHarness />,
      { actor, path: `/settings/integrations?org=${actor.organizationId}`, routes: {} },
      async () => {
        fireEvent.change(screen.getByLabelText('Integration name'), {
          target: { value: 'Family A Bot' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Switch to Family B' }));
        expect((screen.getByLabelText('Integration name') as HTMLInputElement).value).toBe('');
        fireEvent.change(screen.getByLabelText('Integration name'), {
          target: { value: 'Family B Bot' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
        expect(submitted).toEqual([{ name: 'Family B Bot', integrationFamilyId: 'fam-b' }]);
      },
    );
  });

  it('resets ReviewPermissions draft when an inquiry is revised with a new updatedAt and content', async () => {
    const actor = await buildActorInSpace({ organization: 'owner' });
    const { entity: inquiryEntity } = await buildInquiry({
      type: 'changeEntitlements',
      sourceModel: 'Organization',
      sourceOrganizationId: actor.organizationId,
      targetModel: 'Organization',
      targetOrganizationId: actor.organizationId,
      content: { add: [], remove: ['ent-old'] },
    });
    const inquiryV1 = {
      ...(inquiryEntity.__serialize() as InquiryItem),
      updatedAt: '2026-12-30T00:00:00.000Z',
    };
    const inquiryV2: InquiryItem = {
      ...inquiryV1,
      updatedAt: '2026-12-30T01:00:00.000Z',
      content: { add: [], remove: ['ent-new'] },
    };
    const Review = changeEntitlementsComponents.target?.review;
    if (!Review) throw new Error('Expected changeEntitlements target review component');

    const RevisionHarness = () => {
      const [current, setCurrent] = useState<InquiryItem>(inquiryV1);
      return (
        <>
          <button type="button" onClick={() => setCurrent(inquiryV2)}>
            Revise inquiry
          </button>
          <Review inquiry={current} onClose={() => {}} />
        </>
      );
    };

    await withPage(
      <RevisionHarness />,
      { actor, path: `/inquiries?org=${actor.organizationId}`, routes: {} },
      async () => {
        fireEvent.click(screen.getByRole('checkbox'));
        expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
        expect(
          (screen.getByRole('button', { name: 'Approve selected' }) as HTMLButtonElement).disabled,
        ).toBe(true);

        fireEvent.click(screen.getByRole('button', { name: 'Revise inquiry' }));
        expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
        expect(
          (screen.getByRole('button', { name: 'Approve selected' }) as HTMLButtonElement).disabled,
        ).toBe(false);
      },
    );
  });

  it('submits CreateTokenModal relative expiry directly to the API without client clock math', async () => {
    const actor = await buildActorInSpace({ organization: 'owner' });
    const ownerKey = `owner:Organization:organizationId:${actor.organizationId}`;
    const submitted: Array<{ name: string; expiresAt?: string | { relativeMs: number } | null }> =
      [];

    await withPage(
      <CreateTokenModal
        ownerKey={ownerKey}
        isSaving={false}
        onClose={() => {}}
        onSubmit={(data) => {
          submitted.push({ name: data.name, expiresAt: data.expiresAt });
          useAppStore.getState().editors.token.remove({ ownerKey, id: EDITOR_DRAFT });
        }}
      />,
      { actor, path: `/settings/tokens?org=${actor.organizationId}`, routes: {} },
      async () => {
        act(() => {
          useAppStore.getState().editors.token.update(
            { ownerKey, id: EDITOR_DRAFT },
            {
              name: 'Relative Draft Token',
              role: 'owner',
              expiresAt: { relativeMs: 7 * DAY_MS },
            },
            { baseline: { name: '', role: 'owner', expiresAt: null }, commit: true },
          );
        });
        fireEvent.click(screen.getByRole('button', { name: 'Create Token' }));
        expect(submitted).toEqual([
          { name: 'Relative Draft Token', expiresAt: { relativeMs: 7 * DAY_MS } },
        ]);
      },
    );
  });
});
