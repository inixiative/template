/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { EmailComponent } from '@template/db/generated/client/client';
import { MjmlValidationError } from '@template/email/errors/MjmlValidationError';
import { parseBlocks } from '@template/email/render/parseBlocks';
import { saveScopedRow } from '@template/email/render/saveScopedRow';
import type { OwnerScope } from '@template/email/render/types';
import { deriveComponentExpectations } from '@template/email/rules/componentExpectations';
import type { EmailLens } from '@template/email/rules/emailLens';
import { assertNoDuplicateExposedSlots } from '@template/email/validations/assertNoDuplicateExposedSlots';
import { validateConditions } from '@template/email/validations/validateConditions';
import { validateMjml } from '@template/email/validations/validateMjml';
import { indexBy } from '@template/shared/utils/indexBy';

const componentValidationDocuments = (mjml: string): string[] => [
  `<mjml><mj-body>${mjml}</mj-body></mjml>`,
  `<mjml><mj-head>${mjml}</mj-head><mj-body></mj-body></mjml>`,
  `<mjml><mj-head><mj-attributes>${mjml}</mj-attributes></mj-head><mj-body></mj-body></mjml>`,
  `<mjml><mj-body><mj-section><mj-column>${mjml}</mj-column></mj-section></mj-body></mjml>`,
  `<mjml><mj-body><mj-section><mj-column><mj-navbar>${mjml}</mj-navbar></mj-column></mj-section></mj-body></mjml>`,
  `<mjml><mj-body><mj-section><mj-column><mj-social>${mjml}</mj-social></mj-column></mj-section></mj-body></mjml>`,
  `<mjml><mj-body><mj-section><mj-column><mj-accordion>${mjml}</mj-accordion></mj-column></mj-section></mj-body></mjml>`,
  `<mjml><mj-body><mj-section><mj-column><mj-carousel>${mjml}</mj-carousel></mj-column></mj-section></mj-body></mjml>`,
];

const validateComponentMjml = async (mjml: string): Promise<void> => {
  if (/<\/?mjml(\s|>)/i.test(mjml) || /<\/?mj-body(\s|>)/i.test(mjml)) {
    throw new MjmlValidationError([
      {
        line: 1,
        tagName: 'mjml',
        message: 'Email components must be MJML fragments, not complete MJML documents',
      },
    ]);
  }

  let closest: MjmlValidationError | undefined;
  let crash: unknown;
  for (const document of componentValidationDocuments(mjml)) {
    try {
      await validateMjml(document);
      return;
    } catch (error) {
      // why: mjml itself crashes on some elements placed in a parent they do not belong to.
      if (!(error instanceof MjmlValidationError)) crash = error;
      else if (!closest || error.issues.length < closest.issues.length) closest = error;
    }
  }
  throw closest ?? crash;
};

const depthFirstOrder = (inputs: EmailComponent[]): EmailComponent[] => {
  const bySlug = indexBy(inputs, (c) => c.slug);
  const visited = new Set<string>();
  const ordered: EmailComponent[] = [];

  const visit = (component: EmailComponent) => {
    if (visited.has(component.slug)) return;
    visited.add(component.slug);
    for (const ref of component.componentSlugs ?? []) {
      const child = bySlug.get(ref);
      if (child) visit(child);
    }
    ordered.push(component);
  };

  for (const input of inputs) visit(input);
  return ordered;
};

export const validateComponentDraftAndDeriveExpectations = async (
  input: Pick<EmailComponent, 'slug' | 'mjml'>,
  lens?: EmailLens,
): Promise<string[]> => {
  await validateComponentMjml(input.mjml);
  assertNoDuplicateExposedSlots(parseBlocks(input.mjml), input.slug);
  validateConditions(input.mjml, { lens });
  return deriveComponentExpectations(input.mjml);
};

export const saveValidatedComponents = async (
  inputs: EmailComponent[],
  ctx: OwnerScope,
): Promise<EmailComponent[]> => {
  const saved: EmailComponent[] = [];
  for (const input of depthFirstOrder(inputs)) {
    saved.push(await saveScopedRow('emailComponent', input, ctx));
  }
  return saved;
};

export const saveComponents = async (
  inputs: EmailComponent[],
  ctx: OwnerScope,
  lens?: EmailLens,
): Promise<EmailComponent[]> => {
  const validated: EmailComponent[] = [];
  for (const input of depthFirstOrder(inputs)) {
    const expectations = await validateComponentDraftAndDeriveExpectations(input, lens);
    validated.push({ ...input, expectations });
  }
  return saveValidatedComponents(validated, ctx);
};
