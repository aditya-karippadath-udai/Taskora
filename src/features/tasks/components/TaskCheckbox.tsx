import {Check} from 'lucide-react';
import {cn} from '@/utils/cn';
import type {TaskPriority} from '@/features/tasks/types/task';

export interface TaskCheckboxProps {
  checked: boolean;
  priority?: TaskPriority;
  onToggle: () => void;
  disabled?: boolean;
  label?: string;
  size?: 'sm' | 'md';
}

const PRIORITY_RING: Record<TaskPriority, string> = {
  1: 'border-status-danger hover:bg-status-danger-subtle',
  2: 'border-status-warning hover:bg-status-warning-subtle',
  3: 'border-accent-primary hover:bg-accent-primary-subtle',
  4: 'border-content-muted/70 hover:bg-surface-hover',
};

export function TaskCheckbox({
  checked,
  priority = 4,
  onToggle,
  disabled = false,
  label = 'Toggle task completion',
  size = 'md',
}: TaskCheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={cn(
        'group/cb inline-flex shrink-0 items-center justify-center rounded-full border-2 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]',
        checked
          ? 'border-accent-secondary bg-accent-secondary text-white scale-100'
          : cn('bg-transparent', PRIORITY_RING[priority]),
      )}
    >
      <Check
        className={cn(
          'transition-all duration-150',
          size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3',
          checked
            ? 'scale-100 opacity-100'
            : 'scale-50 opacity-0 group-hover/cb:opacity-60 text-content-muted',
        )}
        strokeWidth={2.75}
        aria-hidden="true"
      />
    </button>
  );
}
