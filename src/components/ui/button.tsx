import * as React from 'react';
import ButtonBase from '@mui/material/ButtonBase';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium ring-offset-background transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]',
  {
    variants: {
      variant: {
        default:     'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm',
        secondary:   'bg-secondary text-secondary-foreground hover:bg-secondary/90 shadow-sm',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-sm',
        outline:     'border border-border bg-white text-foreground hover:bg-muted/60',
        ghost:       'text-muted-foreground hover:bg-black/[0.04] hover:text-foreground',
        link:        'text-primary underline-offset-4 hover:underline p-0 h-auto',
        success:     'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm:      'h-8 rounded-lg px-3 text-xs',
        lg:      'h-11 rounded-xl px-6 text-base',
        icon:    'h-10 w-10',
        'icon-sm':'h-8 w-8 rounded-lg',
      },
    },
    defaultVariants: {
      variant: 'default',
      size:    'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size, className }));
    if (asChild) return <Slot className={classes} ref={ref} {...props} />;
    return <ButtonBase className={classes} ref={ref} type={props.type ?? 'submit'} disableRipple {...props} />;
  }
);
Button.displayName = 'Button';

// eslint-disable-next-line react-refresh/only-export-components -- shadcn/ui convention: variants live next to their component
export { Button, buttonVariants };
