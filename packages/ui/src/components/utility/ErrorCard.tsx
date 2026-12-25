/**
 * @atlas
 * @kind component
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
    <Card role="alert" className="border-destructive/40">
      <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2 text-destructive">
            <Icon icon="lucide:alert-triangle" className="h-5 w-5 shrink-0" aria-hidden />
            {described.message}
          </CardTitle>
          {guidanceMessage && <CardDescription>{guidanceMessage}</CardDescription>}
        </div>
        <div className="flex shrink-0 gap-2">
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
        <CardContent>
          <pre className="text-xs text-muted-foreground whitespace-pre-wrap break-all bg-muted p-4 rounded-md overflow-auto">
            {described.detail}
          </pre>
        </CardContent>
      )}
    </Card>
  );
};
