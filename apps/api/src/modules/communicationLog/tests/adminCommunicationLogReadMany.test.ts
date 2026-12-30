import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import {
  CommunicationChannel,
  CommunicationLogOwnerModel,
  CommunicationReasonCode,
  CommunicationStatus,
  PlatformRole,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createCommunicationComponentVersion,
  createCommunicationLog,
  createEmailComponent,
  createEmailTemplate,
  createUser,
} from '@template/db/test';
import { communicationLogRouter } from '#/modules/communicationLog';
import { adminRouter } from '#/routes/admin';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

const RESET_LINK = 'https://example.com/synthetic-reset-token';

describe('GET /api/admin/communicationLog', () => {
  let harness: ReturnType<typeof createTestApp>;
  let templateId: string;
  const TEMPLATE_SLUG = 'password-reset-admin-test';
  const COMPONENT_SLUG = 'brand-footer-admin-test';

  beforeEach(async () => {
    const { entity: mockUser } = await createUser({ platformRole: PlatformRole.superadmin });
    harness = createTestApp({
      mockUser,
      mount: [
        (app) => {
          app.route('/api/admin', adminRouter);
          app.route('/api/v1/communicationLog', communicationLogRouter);
        },
      ],
    });
    const { entity: template } = await createEmailTemplate({
      ownerModel: 'default',
      name: 'Password Reset',
      slug: TEMPLATE_SLUG,
    });
    const { entity: component } = await createEmailComponent({
      ownerModel: 'default',
      slug: COMPONENT_SLUG,
    });
    templateId = template.id;

    const { entity: failedLog } = await createCommunicationLog({
      ownerModel: CommunicationLogOwnerModel.platform,
      channel: CommunicationChannel.email,
      emailTemplateId: template.id,
      address: 'failed@example.com',
      sendKey: 'user.passwordResetRequested:password-reset:synthetic',
      status: CommunicationStatus.failed,
      reasonCode: CommunicationReasonCode.permanent,
      error: 'The mailbox does not exist',
      evaluatedMjml: `<mjml>${RESET_LINK}</mjml>`,
      variables: { data: { passwordResetUrl: RESET_LINK } },
      renderIssues: [{ kind: 'missing_variable', path: 'x' }],
    });
    await createCommunicationComponentVersion({
      communicationLogId: failedLog.id,
      slug: component.slug,
      emailComponentId: component.id,
    });
    await createCommunicationLog({
      ownerModel: CommunicationLogOwnerModel.platform,
      channel: CommunicationChannel.email,
      address: 'sent@example.com',
      status: CommunicationStatus.sent,
    });
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('says which email failed, for whom and why, omitting sensitive body/variables/renderIssues', async () => {
    const response = await harness.fetch(
      get('/api/admin/communicationLog?searchFields[status]=failed'),
    );

    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<Record<string, unknown>[]>(response);
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({
      channel: 'email',
      kind: null,
      ownerModel: 'platform',
      sendKey: 'user.passwordResetRequested:password-reset:synthetic',
      address: 'failed@example.com',
      status: 'failed',
      reasonCode: 'permanent',
      error: 'The mailbox does not exist',
      emailTemplateId: templateId,
    });
    expect(data[0]).not.toHaveProperty('evaluatedMjml');
    expect(data[0]).not.toHaveProperty('variables');
    expect(data[0]).not.toHaveProperty('renderIssues');
  });

  it('simple search covers the address, template name, error and send key, and nothing the email said', async () => {
    const search = async (query: string) => {
      const response = await harness.fetch(get(`/api/admin/communicationLog?${query}`));
      expect(response.status).toBe(200);
      return (await parseSuccessBody<{ address: string }[]>(response)).data;
    };

    for (const text of ['failed@example', 'mailbox', 'password-reset', 'Password Reset'])
      expect(
        (await search(`search=${encodeURIComponent(text)}`)).map(({ address }) => address),
      ).toEqual(['failed@example.com']);
    expect(await search('search=synthetic-reset-token')).toEqual([]);
  });

  it('filters by template slug and component slug, and exposes both sources through readLens?ownerModel=platform', async () => {
    const byTemplate = await harness.fetch(
      get(`/api/admin/communicationLog?searchFields[emailTemplate][slug][equals]=${TEMPLATE_SLUG}`),
    );
    expect(byTemplate.status).toBe(200);
    expect(
      (await parseSuccessBody<{ address: string }[]>(byTemplate)).data.map(
        ({ address }) => address,
      ),
    ).toEqual(['failed@example.com']);

    const byComponent = await harness.fetch(
      get(
        `/api/admin/communicationLog?searchFields[componentVersions][some][emailComponent][slug][equals]=${COMPONENT_SLUG}`,
      ),
    );
    expect(byComponent.status).toBe(200);
    expect(
      (await parseSuccessBody<{ address: string }[]>(byComponent)).data.map(
        ({ address }) => address,
      ),
    ).toEqual(['failed@example.com']);

    const lensResponse = await harness.fetch(
      get('/api/v1/communicationLog/readLens?ownerModel=platform'),
    );
    expect(lensResponse.status).toBe(200);
    const { data: lens } = await parseSuccessBody<{
      sourceValues: {
        model: string;
        field: string;
        options: { value: string; label?: string }[];
      }[];
    }>(lensResponse);

    const templateSource = lens.sourceValues.find(
      (entry) => entry.model === 'EmailTemplate' && entry.field === 'slug',
    );
    const componentSource = lens.sourceValues.find(
      (entry) => entry.model === 'EmailComponent' && entry.field === 'slug',
    );
    expect(templateSource?.options).toContainEqual({
      value: TEMPLATE_SLUG,
      label: 'Password Reset',
    });
    expect(componentSource?.options).toContainEqual({
      value: COMPONENT_SLUG,
    });
  });
});
