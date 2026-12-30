/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import {
  type IntegrationProvider,
  integrationProviders,
} from '@template/ui/lib/integrationProviders';

export type CreateIntegrationCopy = {
  title: string;
  placeholder: string;
  hint: string;
  submit: string;
};

const customCopy: CreateIntegrationCopy = {
  title: 'Add custom integration',
  placeholder: 'My integration',
  hint: 'A custom integration has no provider. Names are unique per owner.',
  submit: 'Add',
};

export const createIntegrationCopy = (
  provider: IntegrationProvider | null,
): CreateIntegrationCopy => {
  if (!provider) return customCopy;
  const { label } = integrationProviders[provider];
  return {
    title: `Connect ${label}`,
    placeholder: `My ${label}`,
    hint: `Names are unique per owner, so you can connect several ${label} accounts.`,
    submit: 'Connect',
  };
};
