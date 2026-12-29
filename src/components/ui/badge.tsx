import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors border',
  {
    variants: {
      variant: {
        default:     'bg-primary/10 text-primary border-primary/15',
        secondary:   'bg-secondary/10 text-secondary border-secondary/15',
        destructive: 'bg-destructive/10 text-destructive border-destructive/15',
        outline:     'bg-transparent text-foreground border-border',
        success:     'bg-emerald-50 text-emerald-700 border-emerald-200/70',
        warning:     'bg-amber-50 text-amber-700 border-amber-200/70',
        pending:     'bg-amber-50 text-amber-700 border-amber-200/70',
        completed:   'bg-emerald-50 text-emerald-700 border-emerald-200/70',
        cancelled:   'bg-red-50 text-red-600 border-red-200/70',
        muted:       'bg-muted text-muted-foreground border-transparent',
      },
    },
    defaultVariants: { variant: 'default' },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

// eslint-disable-next-line react-refresh/only-export-components -- shadcn/ui convention: variants live next to their component
export { Badge, badgeVariants };
