import * as React from 'react';
import {Search, X} from 'lucide-react';
import {cn} from '@/utils/cn';

export interface SearchInputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type'
> {
  onClear?: () => void;
  containerClassName?: string;
  rightSlot?: React.ReactNode;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({className, containerClassName, value, onClear, rightSlot, ...props}, ref) => {
    const hasValue = typeof value === 'string' && value.length > 0;

    return (
      <div className={cn('relative flex items-center w-full', containerClassName)}>
        <Search
          className="pointer-events-none absolute left-3 h-4 w-4 text-content-muted"
          aria-hidden="true"
        />
        <input
          ref={ref}
          type="search"
          value={value}
          className={cn(
            'flex h-10 w-full rounded-md border border-border-default bg-surface-secondary pl-9 pr-10 text-sm text-content-main placeholder:text-content-muted transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 [&::-webkit-search-cancel-button]:hidden',
            className,
          )}
          {...props}
        />
        <div className="absolute right-2.5 flex items-center gap-1.5">
          {hasValue && onClear && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear search"
              className="rounded p-1 text-content-muted hover:bg-surface-hover hover:text-content-main transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          {rightSlot}
        </div>
      </div>
    );
  },
);

SearchInput.displayName = 'SearchInput';
