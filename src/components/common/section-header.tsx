import * as React from 'react';
import {cn} from '@/utils/cn';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}

export function SectionHeader({title, subtitle, action, className}: SectionHeaderProps) {
  return (
    <div className={cn('flex items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        <h2 className="font-display text-base font-semibold tracking-tight text-content-main truncate">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-xs text-content-secondary">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
