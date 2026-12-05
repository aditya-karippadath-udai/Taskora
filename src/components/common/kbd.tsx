import type {ReactNode} from 'react';
import {cn} from '@/utils/cn';

export function Kbd({children, className}: {children: ReactNode; className?: string}) {
  return (
    <kbd
      className={cn(
        'inline-flex items-center justify-center rounded border border-border-default bg-surface-secondary px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none text-content-secondary tabular-nums',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
