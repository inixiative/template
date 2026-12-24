/**
 * @atlas
 * @kind component
 * @partOf feature:integrations, primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { providersInIntegrationFamily } from '@inixiative/integrations/catalog/providersInIntegrationFamily';
import type { IntegrationFamilyKey } from '@template/db';
import { Button, skeletonAttributes, useIsSkeleton } from '@template/ui/components/primitives';
import {
  type IntegrationProvider,
  integrationProviders,
} from '@template/ui/lib/integrationProviders';
import { cn } from '@template/ui/lib/utils';
import { countBy } from 'es-toolkit';

const isOfferedProvider = (key: string): key is IntegrationProvider => key in integrationProviders;

export type IntegrationFamilyMember = { provider: string | null };

type IntegrationFamilyProductsProps = {
  integrationFamilyKey: IntegrationFamilyKey;
  members?: IntegrationFamilyMember[];
  onAdd: (provider: IntegrationProvider) => void;
};

const connectedTitle = (label: string, count?: number) => {
  if (count === undefined) return label;
  return count > 0 ? `${label}: ${count} connected` : `${label}: not connected`;
};

export const IntegrationFamilyProducts = ({
  integrationFamilyKey,
  members,
  onAdd,
}: IntegrationFamilyProductsProps) => {
  const isSkeleton = useIsSkeleton();
  const integrationsPerProvider = members && countBy(members, (member) => member.provider ?? '');
  const products = providersInIntegrationFamily(integrationFamilyKey)
    .map(({ key }) => key)
    .filter(isOfferedProvider);

  return (
    <ul
      {...skeletonAttributes(isSkeleton)}
      aria-label="Products in this family"
      className="flex flex-wrap items-center gap-4"
    >
      {products.map((provider) => {
        const count = integrationsPerProvider && (integrationsPerProvider[provider] ?? 0);
        const { label, icon } = integrationProviders[provider];
        return (
          <li
            key={provider}
            data-testid={`integration-family-product-${provider}`}
            data-active={Boolean(count)}
            title={connectedTitle(label, count)}
            className="flex items-center gap-1.5"
          >
            <span className="relative">
              <Icon
                icon={icon}
                aria-label={label}
                className={cn(
                  'h-6 w-6',
                  count === 0 && 'text-muted-foreground opacity-40 grayscale',
                )}
              />
              {count && count > 1 ? (
                <span className="absolute -right-2 -top-2 rounded-full bg-primary px-1 font-mono text-[10px] text-primary-foreground">
                  {count}
                </span>
              ) : null}
            </span>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Add ${label}`}
              onClick={() => onAdd(provider)}
            >
              <Icon icon="lucide:plus" className="h-4 w-4" />
            </Button>
          </li>
        );
      })}
    </ul>
  );
};
