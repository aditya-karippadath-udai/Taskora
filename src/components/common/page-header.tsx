import * as React from 'react';
import {cn} from '@/utils/cn';

export interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({title, description, meta, actions, className}: PageHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 pb-5 border-b border-border-subtle sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-content-main text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-content-secondary leading-relaxed">
            {description}
          </p>
        )}
        {meta && <p className="mt-1.5 text-xs text-content-muted">{meta}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
