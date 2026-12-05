import {Loader2} from 'lucide-react';
import {cn} from '@/utils/cn';

export interface LoadingIndicatorProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeMap = {
  sm: 'h-3.5 w-3.5',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
} as const;

export function LoadingIndicator({label, size = 'md', className}: LoadingIndicatorProps) {
  return (
    <div className={cn('inline-flex items-center gap-2 text-sm text-content-secondary', className)}>
      <Loader2
        className={cn('animate-spin text-accent-primary', sizeMap[size])}
        aria-hidden="true"
      />
      {label && <span>{label}</span>}
    </div>
  );
}

export function Skeleton({className}: {className?: string}) {
  return (
    <div
      className={cn('animate-pulse rounded-md bg-surface-secondary', className)}
      aria-hidden="true"
    />
  );
}
