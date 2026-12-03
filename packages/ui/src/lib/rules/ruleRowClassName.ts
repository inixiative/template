/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { cn } from '@template/ui/lib/utils';

export const ruleRowClassName = (isSentence: boolean | undefined): string =>
  cn(
    'flex flex-wrap items-center gap-2',
    !isSentence && 'rounded-md border border-border bg-card px-2.5 py-2 shadow-sm',
  );
