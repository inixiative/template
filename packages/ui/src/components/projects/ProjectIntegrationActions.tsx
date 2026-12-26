/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { Confirmation } from '@template/ui/components/confirmation/Confirmation';
import { Button } from '@template/ui/components/primitives';

type ProjectIntegrationActionsProps = {
  displayName?: string;
  isExpanded?: boolean;
  canDisconnect?: boolean;
  isDisconnecting?: boolean;
  onToggleDetails?: () => void;
  onDisconnect?: () => void;
};

const toggleDetailsAriaLabel = (displayName?: string, isExpanded?: boolean) => {
  if (!displayName) return undefined;
  return isExpanded ? `Hide ${displayName} configuration` : `Configure ${displayName}`;
};

export const ProjectIntegrationActions = ({
  displayName,
  isExpanded = false,
  canDisconnect = true,
  isDisconnecting = false,
  onToggleDetails,
  onDisconnect,
}: ProjectIntegrationActionsProps) => (
  <div className="flex items-center gap-2">
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-expanded={isExpanded}
      aria-label={toggleDetailsAriaLabel(displayName, isExpanded)}
      onClick={onToggleDetails}
    >
      <Icon icon="lucide:settings-2" className="mr-1.5 h-4 w-4" />
      {isExpanded ? 'Hide' : 'Configure'}
    </Button>
    {canDisconnect ? (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={isDisconnecting}
        aria-label={displayName ? `Disconnect ${displayName}` : undefined}
        onClick={onDisconnect}
        confirmation={
          <Confirmation
            title={displayName ? `Disconnect ${displayName}?` : 'Disconnect this integration?'}
            description="This project stops using it. The integration itself stays."
            confirmLabel="Disconnect"
            variant="destructive"
          />
        }
      >
        <Icon icon="lucide:unlink" className="mr-1.5 h-4 w-4 text-destructive" />
        Disconnect
      </Button>
    ) : null}
  </div>
);
