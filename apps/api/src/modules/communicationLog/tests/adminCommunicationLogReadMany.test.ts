import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import {
  CommunicationLogSenderModel,
  CommunicationReasonCode,
  CommunicationStatus,
  PlatformRole,
} from '@template/db/generated/client/enums';
import { cleanupTouchedTables, createCommunicationLog, createUser } from '@template/db/test';
import { adminRouter } from '#/routes/admin';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

const RESET_LINK = 'https://example.com/synthetic-reset-token';

describe('GET /api/admin/communicationLog', () => {
  let harness: ReturnType<typeof createTestApp>;

  beforeEach(async () => {
    const { entity: mockUser } = await createUser({ platformRole: PlatformRole.superadmin });
    harness = createTestApp({ mockUser, mount: [(app) => app.route('/api/admin', adminRouter)] });
    await createCommunicationLog({
      senderModel: CommunicationLogSenderModel.platform,
      address: 'failed@example.com',
      sendKey: 'user.passwordResetRequested:password-reset:synthetic',
      status: CommunicationStatus.failed,
      reasonCode: CommunicationReasonCode.permanent,
      error: 'The mailbox does not exist',
      evaluatedMjml: `<mjml>${RESET_LINK}</mjml>`,
      variables: { data: { passwordResetUrl: RESET_LINK } },
    });
    await createCommunicationLog({
      senderModel: CommunicationLogSenderModel.platform,
      address: 'sent@example.com',
      status: CommunicationStatus.sent,
    });
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('says which email failed, for whom and why, without its text', async () => {
    const response = await harness.fetch(
      get('/api/admin/communicationLog?searchFields[status]=failed'),
    );

    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<Record<string, unknown>[]>(response);
    expect(data).toEqual([
      {
        id: expect.any(String),
        createdAt: expect.any(String),
        sendKey: 'user.passwordResetRequested:password-reset:synthetic',
        address: 'failed@example.com',
        status: 'failed',
        reasonCode: 'permanent',
        error: 'The mailbox does not exist',
      },
    ]);
  });

  it('simple search covers the address, the error and the send key, and nothing the email said', async () => {
    const search = async (query: string) => {
      const response = await harness.fetch(get(`/api/admin/communicationLog?${query}`));
      expect(response.status).toBe(200);
      return (await parseSuccessBody<{ address: string }[]>(response)).data;
    };

    for (const text of ['failed@example', 'mailbox', 'password-reset'])
      expect((await search(`search=${text}`)).map(({ address }) => address)).toEqual([
        'failed@example.com',
      ]);
    expect(await search('search=synthetic-reset-token')).toEqual([]);
  });
});
