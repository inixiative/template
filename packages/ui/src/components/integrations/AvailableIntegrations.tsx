/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import { useLocation } from '@tanstack/react-router';
import { AvailableProviderTile } from '@template/ui/components/integrations/AvailableProviderTile';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@template/ui/components/primitives';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import {
  type IntegrationProvider,
  integrationProviderEntry,
} from '@template/ui/lib/integrationProviders';
import type { ownerIntegrationsQueryOptions } from '@template/ui/lib/ownerIntegrationsQueryOptions';
import { useId, useState } from 'react';

type AvailableIntegrationsProps = {
  integrationsQuery: ReturnType<typeof ownerIntegrationsQueryOptions>;
  providers: Array<IntegrationProvider | null>;
  connectedProviders: Array<IntegrationProvider | null>;
  canConnect: (provider: IntegrationProvider | null) => boolean;
  connectSectionIdOf: (provider: IntegrationProvider | null) => string;
};

export const AvailableIntegrations = ({
  integrationsQuery,
  providers,
  connectedProviders,
  canConnect,
  connectSectionIdOf,
}: AvailableIntegrationsProps) => {
  const { hash } = useLocation();
  const searchId = useId();
  const [search, setSearch] = useState('');
  const searchedText = search.trim();
  const matchesSearch = (provider: IntegrationProvider | null) =>
    integrationProviderEntry(provider).label.toLowerCase().includes(searchedText.toLowerCase());
  const shownProviders = providers.filter(
    (provider) => matchesSearch(provider) || hash === connectSectionIdOf(provider),
  );

  const noProviderMessage = () => {
    if (!searchedText) return 'Every integration is connected.';
    if (connectedProviders.some(matchesSearch))
      return `Already connected above for "${searchedText}".`;
    return `No integrations match "${searchedText}".`;
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <CardTitle>Available integrations</CardTitle>
          <CardDescription>Connect an integration or add a custom integration.</CardDescription>
        </div>
        {providers.length > 4 || search ? (
          <div className="w-full sm:w-64">
            <Label htmlFor={searchId} className="sr-only">
              Search integrations
            </Label>
            <Input
              id={searchId}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search integrations…"
            />
          </div>
        ) : null}
      </CardHeader>
      <CardContent>
        <Skeleton query={integrationsQuery} errorMessage="Integrations could not be loaded.">
          {() =>
            shownProviders.length > 0 ? (
              <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {shownProviders.map((provider) => (
                  <AvailableProviderTile
                    key={provider ?? 'custom'}
                    provider={provider}
                    canConnect={canConnect(provider)}
                    connectSectionId={connectSectionIdOf(provider)}
                  />
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">{noProviderMessage()}</p>
            )
          }
        </Skeleton>
      </CardContent>
    </Card>
  );
};
