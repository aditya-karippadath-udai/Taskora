import * as React from 'react';
import {cva, type VariantProps} from 'class-variance-authority';
import {cn} from '@/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 border',
  {
    variants: {
      variant: {
        neutral: 'border-border-default bg-surface-secondary text-content-secondary',
        primary: 'border-accent-primary/25 bg-accent-primary-subtle text-accent-primary',
        success: 'border-accent-secondary/25 bg-accent-secondary-subtle text-accent-secondary',
        warning: 'border-status-warning/25 bg-status-warning-subtle text-status-warning',
        danger: 'border-status-danger/25 bg-status-danger-subtle text-status-danger',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({className, variant, ...props}: BadgeProps) {
  return <span className={cn(badgeVariants({variant}), className)} {...props} />;
}
