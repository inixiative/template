/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { Button } from '@template/ui/components/primitives/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@template/ui/components/primitives/Card';
import { SkeletonContext } from '@template/ui/components/primitives/SkeletonContext';
import { describeError } from '@template/ui/lib/describeError';

type ErrorCardProps = { error: unknown; message?: string; reset?: () => void };

export const ErrorCard = ({ error, message, reset }: ErrorCardProps) => {
  const described = describeError(error, message);
  return (
    <SkeletonContext value={false}>
      <Card role="alert" className="border-destructive/40">
        <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle className="flex items-center gap-2 text-destructive">
            <Icon icon="lucide:alert-triangle" className="h-5 w-5 shrink-0" aria-hidden />
            {described.message}
          </CardTitle>
          {reset && (
            <Button variant="outline" size="sm" onClick={() => reset()}>
              Try again
            </Button>
          )}
        </CardHeader>
        {described.detail && (
          <CardContent>
            <pre className="text-xs text-muted-foreground whitespace-pre-wrap break-all bg-muted p-4 rounded-md overflow-auto">
              {described.detail}
            </pre>
          </CardContent>
        )}
      </Card>
    </SkeletonContext>
  );
};
