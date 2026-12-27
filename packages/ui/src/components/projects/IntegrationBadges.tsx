/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses none
 */
import { Badge } from '@template/ui/components/primitives';
import { integrationProviderLabel } from '@template/ui/lib/integrationProviders';
import { ownerModelLabel } from '@template/ui/lib/ownerModelLabel';

type IntegrationBadgesProps = {
  provider?: string | null;
  ownerModel?: string | null;
  ownerName?: string | null;
  projectOwnerModel?: string | null;
};

export const IntegrationBadges = ({
  provider,
  ownerModel,
  ownerName,
  projectOwnerModel,
}: IntegrationBadgesProps) => {
  const providerLabel = integrationProviderLabel(provider);
  const ownerLabel =
    ownerModel !== projectOwnerModel ? (ownerName ?? ownerModelLabel(ownerModel)) : null;
  return (
    <>
      {providerLabel ? (
        <Badge variant="outline" className="text-[11px]">
          {providerLabel}
        </Badge>
      ) : null}
      {ownerLabel ? (
        <Badge variant="secondary" className="text-[11px]">
          {ownerLabel}
        </Badge>
      ) : null}
    </>
  );
};
