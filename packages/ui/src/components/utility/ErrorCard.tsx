/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { Button } from '@template/ui/components/primitives/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@template/ui/components/primitives/Card';
import { describeError } from '@template/ui/lib/describeError';
import { describeGuidance } from '@template/ui/lib/describeGuidance';

type ErrorCardProps = { error: unknown; message?: string; reset?: () => void };

export const ErrorCard = ({ error, message, reset }: ErrorCardProps) => {
  const described = describeError(error, message);
  const { message: guidanceMessage, action } = describeGuidance(error) ?? {};
  return (
    <Card role="alert" className="@container border-destructive/40">
      <CardHeader className="gap-3 space-y-0 p-4 @md:flex-row @md:items-center @md:justify-between @md:gap-4 @md:p-6">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2 text-base text-destructive @md:text-2xl @md:leading-none">
            <Icon icon="lucide:alert-triangle" className="h-5 w-5 shrink-0" aria-hidden />
            {described.message}
          </CardTitle>
          {guidanceMessage && <CardDescription>{guidanceMessage}</CardDescription>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {action && (
            <Button type="button" size="sm" onClick={action.onClick}>
              {action.label}
            </Button>
          )}
          {reset && (
            <Button type="button" variant="outline" size="sm" onClick={() => reset()}>
              Try again
            </Button>
          )}
        </div>
      </CardHeader>
      {described.detail && (
        <CardContent className="p-4 pt-0 @md:p-6 @md:pt-0">
          <pre className="text-xs text-muted-foreground whitespace-pre-wrap break-all bg-muted p-2 rounded-md overflow-auto @md:p-4">
            {described.detail}
          </pre>
        </CardContent>
      )}
    </Card>
  );
};
