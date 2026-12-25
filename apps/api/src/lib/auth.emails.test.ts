import { afterAll, afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { db, redisClient, redisNamespace } from '@template/db';
import {
  cleanupTouchedTables,
  createAccount,
  createEmailTemplate,
  createUser,
} from '@template/db/test';
import type { SendEmailOptions } from '@template/email/client/types';
import { log } from '@template/shared/logger';
import { appEventHandlers } from '#/appEvents/handlers';
import type { UserPasswordResetRequestedPayload } from '#/appEvents/handlers/user/userPasswordResetRequested';
import type { UserVerificationRequestedPayload } from '#/appEvents/handlers/user/userVerificationRequested';
import { auth } from '#/lib/auth';
import { emailRegistry, emailVerifier } from '#/lib/email';

const adapters = emailRegistry.names().map((name) => ({ name, client: emailRegistry.get(name) }));
const sent: SendEmailOptions[] = [];
const verificationRequestedHandler = spyOn(appEventHandlers, 'user.verificationRequested');
const passwordResetRequestedHandler = spyOn(appEventHandlers, 'user.passwordResetRequested');
const verifier = spyOn(emailVerifier, 'verify').mockImplementation(async (email) => ({
  email,
  status: 'deliverable',
}));

beforeEach(() => {
  for (const { name } of adapters) emailRegistry.unregister(name);
  emailRegistry.register('auth-email-recorder', {
    send: async (options) => {
      sent.push(options);
      return { id: 'auth-email-recorded', success: true };
    },
    sendBatch: async () => {
      throw new Error('Auth emails are sent one at a time');
    },
  });
});

afterEach(async () => {
  sent.length = 0;
  verificationRequestedHandler.mockClear();
  passwordResetRequestedHandler.mockClear();
  emailRegistry.unregister('auth-email-recorder');
  for (const { name, client } of adapters) emailRegistry.register(name, client);
  await cleanupTouchedTables(db);
});

afterAll(() => {
  verificationRequestedHandler.mockRestore();
  passwordResetRequestedHandler.mockRestore();
  verifier.mockRestore();
});

const createVerificationTemplate = () =>
  createEmailTemplate({
    slug: 'email-verification',
    subject: 'Verify your email',
    kind: 'system',
    mjml: '<mjml><mj-body><mj-section><mj-column><mj-text><a href="{{data.verificationUrl}}">Verify email</a></mj-text></mj-column></mj-section></mj-body></mjml>',
  });

const createWelcomeTemplate = () =>
  createEmailTemplate({
    slug: 'welcome',
    subject: 'Welcome',
    kind: 'system',
    mjml: '<mjml><mj-body><mj-section><mj-column><mj-text>Welcome aboard</mj-text></mj-column></mj-section></mj-body></mjml>',
  });

const createPasswordResetTemplate = () =>
  createEmailTemplate({
    slug: 'password-reset',
    subject: 'Reset your password',
    kind: 'system',
    mjml: '<mjml><mj-body><mj-section><mj-column><mj-text><a href="{{data.passwordResetUrl}}">Reset</a></mj-text></mj-column></mj-section></mj-body></mjml>',
  });

const createAccountSetupTemplate = () =>
  createEmailTemplate({
    slug: 'account-setup',
    subject: 'Finish setting up your account',
    kind: 'system',
    mjml: '<mjml><mj-body><mj-section><mj-column><mj-text><a href="{{data.passwordResetUrl}}">Choose a password</a></mj-text></mj-column></mj-section></mj-body></mjml>',
  });

const lastPasswordLink = () => {
  const data = passwordResetRequestedHandler.mock.lastCall![0]
    .data as UserPasswordResetRequestedPayload;
  return new URL(data.passwordResetUrl);
};

const lastPasswordToken = () => lastPasswordLink().pathname.split('/').at(-1)!;

const signInStatus = async (email: string, password: string) =>
  (await auth.api.signInEmail({ body: { email, password }, asResponse: true })).status;

test('signup delivers a verification email through app events and keeps the account unverified', async () => {
  await createVerificationTemplate();
  await createWelcomeTemplate();
  const email = `signup-${Bun.randomUUIDv7()}@example.com`;
  const password = 'synthetic-signup-password';
  const result = await auth.api.signUpEmail({ body: { name: 'Signup Test', email, password } });

  expect(result.token).toBeNull();
  expect(result.user.emailVerified).toBe(false);
  expect(verificationRequestedHandler).toHaveBeenCalledTimes(1);
  const event = verificationRequestedHandler.mock.calls[0][0];
  const data = event.data as UserVerificationRequestedPayload;
  expect(data.userId).toBe(result.user.id);
  const url = new URL(data.verificationUrl);
  expect(url.origin).toBe(new URL(process.env.API_URL!).origin);
  expect(url.pathname).toBe('/api/auth/verify-email');
  expect(url.searchParams.get('token')).toBeTruthy();
  const recordedEvent = await db.appEvent.findUniqueOrThrow({ where: { id: event.id } });
  expect(recordedEvent.data).toEqual({ userId: result.user.id, verificationUrl: '[MASKED]' });
  expect(JSON.stringify(recordedEvent.data)).not.toContain(url.searchParams.get('token')!);
  expect(sent).toHaveLength(1);
  expect(sent[0].to).toBe(email);
  expect(sent[0].html).toContain(url.searchParams.get('token')!);
  const communication = await db.communicationLog.findFirst({ where: { address: email } });
  expect(communication?.status).toBe('sent');

  const signIn = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  expect(signIn.status).toBe(403);
  expect(((await signIn.json()) as { code: string }).code).toBe('EMAIL_NOT_VERIFIED');
});

test('verifying the email sends the welcome email, which signup alone does not', async () => {
  await createVerificationTemplate();
  await createWelcomeTemplate();
  const email = `welcome-${Bun.randomUUIDv7()}@example.com`;
  await auth.api.signUpEmail({
    body: { name: 'Welcome Test', email, password: 'synthetic-signup-password' },
  });
  expect(sent.map((message) => message.subject)).toEqual(['Verify your email']);

  const data = verificationRequestedHandler.mock.calls[0][0]
    .data as UserVerificationRequestedPayload;
  const token = new URL(data.verificationUrl).searchParams.get('token')!;
  await auth.api.verifyEmail({ query: { token } });

  expect(sent.map((message) => message.subject)).toEqual(['Verify your email', 'Welcome']);
  expect(sent[1].to).toBe(email);
});

test('a verification link is sent only by the first sign-up, never on request', async () => {
  const response = await auth.handler(
    new Request(`${process.env.API_URL}/api/auth/send-verification-email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'someone@example.com' }),
    }),
  );
  expect(response.status).toBe(404);
});

test('an account created already verified gets the welcome email at once', async () => {
  await createWelcomeTemplate();
  const email = `verified-${Bun.randomUUIDv7()}@example.com`;
  const context = await auth.$context;

  await context.internalAdapter.createUser(
    { name: 'Verified Test', email, emailVerified: true },
    { method: 'admin' },
  );

  expect(sent.map((message) => message.subject)).toEqual(['Welcome']);
  expect(sent[0].to).toBe(email);
});

test('requesting a password reset delivers the reset link and masks it in every recorded event and log line', async () => {
  await createPasswordResetTemplate();
  const { entity: user } = await createUser({ email: `reset-${Bun.randomUUIDv7()}@example.com` });
  await createAccount({}, { user });

  const resetPasswordPageUrl = new URL('/resetPassword', process.env.WEB_URL).toString();
  const info = spyOn(log, 'info');
  await auth.api.requestPasswordReset({
    body: { email: user.email, redirectTo: resetPasswordPageUrl },
  });
  const logged = [...info.mock.calls];
  info.mockRestore();

  expect(passwordResetRequestedHandler).toHaveBeenCalledTimes(1);
  const event = passwordResetRequestedHandler.mock.calls[0][0];
  const data = event.data as UserPasswordResetRequestedPayload;
  expect(data.userId).toBe(user.id);
  const url = new URL(data.passwordResetUrl);
  expect(url.pathname).toMatch(/^\/api\/auth\/reset-password\/[^/]+$/);
  expect(url.searchParams.get('callbackURL')).toBe(resetPasswordPageUrl);
  const token = url.pathname.split('/').at(-1)!;
  const landing = await auth.handler(new Request(url.toString()));
  expect(landing.status).toBe(302);
  expect(landing.headers.get('location')).toBe(`${resetPasswordPageUrl}?token=${token}`);
  const recordedEvent = await db.appEvent.findUniqueOrThrow({ where: { id: event.id } });
  expect(recordedEvent.data).toEqual({
    userId: user.id,
    emailVerified: true,
    passwordResetUrl: '[MASKED]',
  });
  expect(JSON.stringify(recordedEvent.data)).not.toContain(token);
  expect(sent).toHaveLength(1);
  expect(sent[0].to).toBe(user.email);
  expect(sent[0].html).toContain(token);
  const outcome = await db.appEvent.findFirstOrThrow({
    where: { name: 'communication.outcomeRecorded' },
  });
  expect(outcome.data).toMatchObject({
    communicationLog: { status: 'sent', evaluatedMjml: '[MASKED]', variables: '[MASKED]' },
  });
  expect(logged.map(([message]) => message)).toContain('appEvent communication.outcomeRecorded');
  expect(JSON.stringify([await db.appEvent.findMany(), logged])).not.toContain(token);

  const lifetimeSeconds = await redisClient().ttl(
    `${redisNamespace.session}:verification:reset-password:${token}`,
  );
  expect(lifetimeSeconds).toBeGreaterThan(55 * 60);
  expect(lifetimeSeconds).toBeLessThanOrEqual(60 * 60);

  const newPassword = 'synthetic-reset-password';
  await auth.api.resetPassword({ body: { token, newPassword } });
  expect(await signInStatus(user.email, newPassword)).toBe(200);
});

test('resetting replaces the password of an account that already has one', async () => {
  await createPasswordResetTemplate();
  await createVerificationTemplate();
  const email = `existing-password-${Bun.randomUUIDv7()}@example.com`;
  const oldPassword = 'synthetic-original-password';
  const { user } = await auth.api.signUpEmail({
    body: { name: 'Reset Test', email, password: oldPassword },
  });
  await db.user.update({ where: { id: user.id }, data: { emailVerified: true } });

  await auth.api.requestPasswordReset({ body: { email } });
  const newPassword = 'synthetic-replacement-password';
  await auth.api.resetPassword({ body: { token: lastPasswordToken(), newPassword } });

  expect(await signInStatus(email, newPassword)).toBe(200);
  expect(await signInStatus(email, oldPassword)).toBe(401);
  expect(await db.account.count({ where: { userId: user.id, providerId: 'credential' } })).toBe(1);
});

test('requesting a reset for an unknown address sends nothing', async () => {
  await auth.api.requestPasswordReset({
    body: { email: `nobody-${Bun.randomUUIDv7()}@example.com` },
  });

  expect(passwordResetRequestedHandler).not.toHaveBeenCalled();
  expect(sent).toHaveLength(0);
});

test('an invited person who signs up gets a link to choose a password, and it logs them in', async () => {
  await createAccountSetupTemplate();
  await createWelcomeTemplate();
  const email = `invited-${Bun.randomUUIDv7()}@example.com`;
  const { entity: user } = await createUser({ email, name: null, emailVerified: false });
  const typedPassword = 'synthetic-typed-at-sign-up';

  const signUp = await auth.api.signUpEmail({
    body: { name: 'Typed Name', email, password: typedPassword },
  });

  expect(signUp.token).toBeNull();
  expect(signUp.user.id).not.toBe(user.id);
  expect(sent.map(({ to, subject }) => ({ to, subject }))).toEqual([
    { to: email, subject: 'Finish setting up your account' },
  ]);
  expect(await db.account.count({ where: { userId: user.id } })).toBe(0);
  expect(await signInStatus(email, typedPassword)).toBe(401);
  expect(lastPasswordLink().searchParams.get('callbackURL')).toBe(
    new URL('/resetPassword', process.env.WEB_URL).href,
  );

  const chosenPassword = 'synthetic-chosen-from-the-inbox';
  await auth.api.resetPassword({
    body: { token: lastPasswordToken(), newPassword: chosenPassword },
  });

  expect(await signInStatus(email, chosenPassword)).toBe(200);
  expect(await signInStatus(email, typedPassword)).toBe(401);
  expect(sent.map(({ subject }) => subject)).toEqual(['Finish setting up your account', 'Welcome']);
  expect(await db.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
    emailVerified: true,
    name: null,
  });
});

test('asking for a new link before verifying sends the setup link', async () => {
  await createVerificationTemplate();
  await createAccountSetupTemplate();
  const email = `new-link-${Bun.randomUUIDv7()}@example.com`;
  await auth.api.signUpEmail({
    body: { name: 'New Link', email, password: 'synthetic-original-password' },
  });

  await auth.api.requestPasswordReset({ body: { email } });

  expect(verificationRequestedHandler).toHaveBeenCalledTimes(1);
  expect(sent.map(({ subject }) => subject)).toEqual([
    'Verify your email',
    'Finish setting up your account',
  ]);
});

test.each([
  { login: 'a password', providerId: 'credential' },
  { login: 'Google', providerId: 'google' },
])('signing up again with a verified email that has $login changes nothing and sends nothing', async ({
  providerId,
}) => {
  const email = `taken-${Bun.randomUUIDv7()}@example.com`;
  const { entity: user } = await createUser({ email, emailVerified: true });
  const { entity: account } = await createAccount({ providerId }, { user });
  const typedPassword = 'synthetic-typed-by-a-stranger';

  await auth.api.signUpEmail({ body: { name: 'Stranger', email, password: typedPassword } });

  expect(sent).toHaveLength(0);
  expect(await db.account.findMany({ where: { userId: user.id } })).toEqual([account]);
  expect(await signInStatus(email, typedPassword)).toBe(401);
});

test.each([
  { opens: 'only the setup link', opensFirstLink: false },
  { opens: 'the first verification link too', opensFirstLink: true },
])('signing up again before verifying sends the setup link, and only its password works, opening $opens', async ({
  opensFirstLink,
}) => {
  await createVerificationTemplate();
  await createAccountSetupTemplate();
  await createWelcomeTemplate();
  const email = `signed-up-twice-${Bun.randomUUIDv7()}@example.com`;
  const typedPasswords = ['synthetic-first-sign-up', 'synthetic-second-sign-up'];
  for (const password of typedPasswords)
    await auth.api.signUpEmail({ body: { name: 'Signed Up Twice', email, password } });

  expect(sent.map(({ subject }) => subject)).toEqual([
    'Verify your email',
    'Finish setting up your account',
  ]);

  if (opensFirstLink) {
    const { verificationUrl } = verificationRequestedHandler.mock.lastCall![0]
      .data as UserVerificationRequestedPayload;
    const token = new URL(verificationUrl).searchParams.get('token')!;
    expect(await auth.api.verifyEmail({ query: { token } })).toMatchObject({ status: true });
    for (const password of typedPasswords) expect(await signInStatus(email, password)).toBe(401);
  }

  const chosenPassword = 'synthetic-chosen-from-the-inbox';
  await auth.api.resetPassword({
    body: { token: lastPasswordToken(), newPassword: chosenPassword },
  });

  expect(await signInStatus(email, chosenPassword)).toBe(200);
  for (const password of typedPasswords) expect(await signInStatus(email, password)).toBe(401);
  expect(sent.filter(({ subject }) => subject === 'Welcome')).toHaveLength(1);
});

test('the sign-up answer never tells whether an email is known', async () => {
  await createAccountSetupTemplate();
  await createVerificationTemplate();
  const { entity: member } = await createUser({
    email: `member-${Bun.randomUUIDv7()}@example.com`,
  });
  await createAccount({}, { user: member });
  const { entity: invited } = await createUser({
    email: `invited-${Bun.randomUUIDv7()}@example.com`,
    emailVerified: false,
  });
  const unknownEmail = `unknown-${Bun.randomUUIDv7()}@example.com`;

  const answers = await Promise.all(
    [member.email, invited.email, unknownEmail].map(async (email) => {
      const { token, user } = await auth.api.signUpEmail({
        body: { name: 'Someone', email, password: 'synthetic-same-answer' },
      });
      return { token, fields: Object.keys(user).sort(), emailVerified: user.emailVerified };
    }),
  );

  expect(answers[0]).toEqual(answers[2]);
  expect(answers[1]).toEqual(answers[2]);
});

test('a reset link proves the inbox, so an unverified account is verified by it once', async () => {
  await createPasswordResetTemplate();
  await createAccountSetupTemplate();
  await createVerificationTemplate();
  await createWelcomeTemplate();
  const email = `unverified-reset-${Bun.randomUUIDv7()}@example.com`;
  await auth.api.signUpEmail({
    body: { name: 'Unverified', email, password: 'synthetic-original-password' },
  });

  for (const newPassword of ['synthetic-second-password', 'synthetic-third-password']) {
    await auth.api.requestPasswordReset({ body: { email } });
    await auth.api.resetPassword({ body: { token: lastPasswordToken(), newPassword } });
    expect(await signInStatus(email, newPassword)).toBe(200);
  }

  expect(sent.filter(({ subject }) => subject === 'Welcome')).toHaveLength(1);
});
