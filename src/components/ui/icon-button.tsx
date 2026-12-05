import * as React from 'react';
import {cva, type VariantProps} from 'class-variance-authority';
import {cn} from '@/utils/cn';

const iconButtonVariants = cva(
  'inline-flex items-center justify-center shrink-0 rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        ghost: 'text-content-secondary hover:bg-surface-hover hover:text-content-main',
        outline:
          'border border-border-default bg-surface-card text-content-secondary hover:bg-surface-hover hover:text-content-main',
        subtle:
          'bg-surface-secondary text-content-secondary hover:bg-surface-hover hover:text-content-main',
        primary: 'bg-accent-primary text-accent-primary-foreground hover:bg-accent-primary-hover',
      },
      size: {
        sm: 'h-7 w-7',
        md: 'h-8 w-8',
        lg: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'ghost',
      size: 'md',
    },
  },
);

export interface IconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof iconButtonVariants> {
  label: string;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({className, variant, size, label, type = 'button', ...props}, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        title={label}
        className={cn(iconButtonVariants({variant, size, className}))}
        {...props}
      />
    );
  },
);

IconButton.displayName = 'IconButton';
