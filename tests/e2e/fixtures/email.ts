/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses primitive:testFactories
 */
import {
  createAccount,
  createEmailTemplate,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
} from '@template/db/test';
import { auth } from '#/lib/auth';
import { testEnvironment } from '../testEnvironment';

testEnvironment();
const { E2E_EMAIL, E2E_PASSWORD } = process.env;
if (!E2E_EMAIL || !E2E_PASSWORD) throw new Error('Expected synthetic browser test credentials');

const { entity: user } = await createUser({ name: 'Maya Chen', email: E2E_EMAIL, image: null });
const password = await (await auth.$context).password.hash(E2E_PASSWORD);
await createAccount({ password, accountId: user.id }, { user });

const welcome = (
  name: string,
  greeting = 'Hello there',
  message = `Welcome to ${name}. Your project space is ready for your first design review.`,
) => ({
  kind: 'activity' as const,
  name: 'Welcome',
  slug: 'welcome',
  subject: `Welcome to ${name}`,
  mjml: `<mjml>
  <mj-head>
    <mj-preview>News from ${name}</mj-preview>
  </mj-head>
  <mj-body background-color="#f0f4f7">
    <mj-section background-color="#153e45" padding="16px 0">
      <mj-column>
        <mj-text color="#ffffff" font-size="16px" font-weight="bold">${name}</mj-text>
      </mj-column>
    </mj-section>
    <mj-section background-color="#ffffff">
      <mj-column>
        <mj-text font-size="22px" color="#153e45" font-weight="bold">${greeting}</mj-text>
        <mj-text font-size="15px" line-height="1.6">${message}</mj-text>
        <mj-button align="left" background-color="#11685e" href="https://example.invalid/project">Open your project</mj-button>
        <mj-text><a style="color:#425760" href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`,
});

await createEmailTemplate(
  { ...welcome('Personal'), ownerModel: 'User', userId: user.id },
  { user },
);
for (const name of ['North Studio', 'West Studio', 'East Studio']) {
  const { entity: organization } = await createOrganization({ name });
  await createOrganizationUser(
    { role: name === 'East Studio' ? 'viewer' : 'admin' },
    { user, organization },
  );
  const owner = { ownerModel: 'Organization' as const, organizationId: organization.id };
  await createEmailTemplate({ ...welcome(name), ...owner }, { organization });
  if (name !== 'North Studio') continue;
  await createEmailTemplate(
    {
      ...welcome(name, 'This week', 'Two new projects are ready to review.'),
      ...owner,
      slug: 'weekly-digest',
      name: 'Weekly digest',
      subject: 'Your week at North Studio',
    },
    { organization },
  );
}

const { context } = await createOrganizationUser({ role: 'admin' }, { user });
const { entity: space } = await createSpace({ name: 'Design team' }, context);
await createSpaceUser({ role: 'admin' }, { ...context, space });
await createEmailTemplate(
  { ...welcome(space.name), ownerModel: 'Space', spaceId: space.id },
  { space },
);
