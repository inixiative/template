/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { ReactNode } from 'react';

export type RuleSurfacePaneProps<T> = {
  surface: T | null | undefined;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  loadingMessage?: string;
  render: (surface: T) => ReactNode;
};

export const RuleSurfacePane = <T,>({
  surface,
  isLoading,
  isError,
  errorMessage,
  loadingMessage,
  render,
}: RuleSurfacePaneProps<T>) => {
  if (isError)
    return (
      <p className="text-sm text-destructive">
        {errorMessage ?? 'Couldn’t load the condition surface. Try again.'}
      </p>
    );
  if (isLoading || surface == null)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {loadingMessage ?? 'Loading the condition surface…'}
      </p>
    );
  return <>{render(surface)}</>;
};
