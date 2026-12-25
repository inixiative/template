/**
 * @atlas
 * @kind component
 * @partOf feature:project, primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { Button } from '@template/ui/components/primitives';

type ConnectedIntegrationActionsProps = {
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

export const ConnectedIntegrationActions = ({
  displayName,
  isExpanded = false,
  canDisconnect = true,
  isDisconnecting = false,
  onToggleDetails,
  onDisconnect,
}: ConnectedIntegrationActionsProps) => (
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
      >
        <Icon icon="lucide:unlink" className="mr-1.5 h-4 w-4 text-destructive" />
        Disconnect
      </Button>
    ) : null}
  </div>
);
