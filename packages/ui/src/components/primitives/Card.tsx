/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */

import { useIsSkeleton } from '@template/ui/components/primitives/SkeletonContext';
import { SkeletonText } from '@template/ui/components/primitives/SkeletonText';
import { skeletonAttributes } from '@template/ui/components/primitives/skeletonAttributes';
import { cn } from '@template/ui/lib/utils';
import * as React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  show?: boolean | (() => boolean);
}

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, show = true, ...props }, ref) => {
    const shouldShow = typeof show === 'function' ? show() : show;
    if (!shouldShow) return null;

    return (
      <div
        ref={ref}
        className={cn('rounded-lg border bg-card text-card-foreground shadow-sm', className)}
        {...props}
      />
    );
  },
);
Card.displayName = 'Card';

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />
  ),
);
CardHeader.displayName = 'CardHeader';

const CardTitle = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3
      ref={ref}
      className={cn('text-2xl font-semibold leading-none tracking-tight', className)}
      {...props}
    />
  ),
);
CardTitle.displayName = 'CardTitle';

const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />
));
CardDescription.displayName = 'CardDescription';

const CardContentSkeleton = () => (
  <div className="space-y-3 text-sm">
    <p>
      <SkeletonText width="66%" />
    </p>
    <p>
      <SkeletonText width="50%" />
    </p>
    <div className="h-9 w-full" />
  </div>
);

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, children, ...props }, ref) => {
    const isSkeleton = useIsSkeleton();
    return (
      <div
        ref={ref}
        className={cn('p-6 pt-0', className)}
        {...props}
        {...skeletonAttributes(isSkeleton)}
      >
        {React.Children.toArray(children).length > 0
          ? children
          : isSkeleton && <CardContentSkeleton />}
      </div>
    );
  },
);
CardContent.displayName = 'CardContent';

const CardSkeleton = () => (
  <Card>
    <CardContent className="pt-6" />
  </Card>
);

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex items-center p-6 pt-0', className)} {...props} />
  ),
);
CardFooter.displayName = 'CardFooter';

export {
  Card,
  CardContent,
  CardContentSkeleton,
  CardDescription,
  CardFooter,
  CardHeader,
  CardSkeleton,
  CardTitle,
};
