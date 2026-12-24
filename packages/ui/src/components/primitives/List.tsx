/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */

import { ListRow } from '@template/ui/components/primitives/ListRow';
import { useIsSkeleton } from '@template/ui/components/primitives/SkeletonContext';
import { SkeletonText } from '@template/ui/components/primitives/SkeletonText';
import { skeletonAttributes } from '@template/ui/components/primitives/skeletonAttributes';
import { cn } from '@template/ui/lib/utils';
import type * as React from 'react';
import { Fragment } from 'react';

export type ListProps<T> = {
  items: T[];
  renderItem: (item: T) => React.ReactNode;
  emptyMessage?: string;
  // An item while loading, built from the same row layout renderItem uses; drawn three times.
  skeletonItem?: React.ReactNode;
  className?: string;
};

export const List = <T,>({
  items,
  renderItem,
  emptyMessage,
  skeletonItem,
  className,
}: ListProps<T>) => {
  const isSkeleton = useIsSkeleton();
  if (!isSkeleton && items.length === 0)
    return emptyMessage ? <p className="text-sm text-muted-foreground">{emptyMessage}</p> : null;

  return (
    <ul className={cn('divide-y rounded-md border', className)} {...skeletonAttributes(isSkeleton)}>
      {isSkeleton
        ? Array.from({ length: 3 }, (_, row) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: skeleton rows have no identity
            <Fragment key={row}>
              {skeletonItem ?? (
                <ListRow
                  name={<SkeletonText widthIndex={row} />}
                  actions={<SkeletonText width="4rem" />}
                />
              )}
            </Fragment>
          ))
        : items.map(renderItem)}
    </ul>
  );
};
