import {Flag} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {Badge} from '@/components/ui/badge';
import type {TaskPriority} from '@/features/tasks/types/task';
import {PRIORITY_META} from '@/features/tasks/utils/taskValidation';
import {cn} from '@/utils/cn';

const PRIORITY_LEVELS: TaskPriority[] = [1, 2, 3, 4];

const BADGE_VARIANT_BY_PRIORITY: Record<
  TaskPriority,
  'danger' | 'warning' | 'primary' | 'neutral'
> = {
  1: 'danger',
  2: 'warning',
  3: 'primary',
  4: 'neutral',
};

export function TaskPriorityBadge({priority}: {priority: TaskPriority}) {
  const meta = PRIORITY_META[priority];
  return (
    <Badge variant={BADGE_VARIANT_BY_PRIORITY[priority]}>
      <Flag className="h-3 w-3" />
      <span>
        {meta.shortLabel} · {meta.label}
      </span>
    </Badge>
  );
}

export function TaskPriorityIndicator({
  priority,
  onChange,
  compact = false,
}: {
  priority: TaskPriority;
  onChange?: (next: TaskPriority) => void;
  compact?: boolean;
}) {
  const meta = PRIORITY_META[priority];

  const triggerContent = (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums transition-colors',
        meta.textClass,
        onChange && 'hover:bg-surface-hover cursor-pointer',
      )}
      title={`Priority: ${meta.label}`}
    >
      <Flag className="h-3 w-3 shrink-0" aria-hidden="true" />
      {!compact && <span>{meta.shortLabel}</span>}
    </span>
  );

  if (!onChange) {
    return triggerContent;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Change priority (currently ${meta.label})`}
          onClick={(event) => event.stopPropagation()}
          className="inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 rounded"
        >
          {triggerContent}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40" onClick={(e) => e.stopPropagation()}>
        {PRIORITY_LEVELS.map((level) => {
          const itemMeta = PRIORITY_META[level];
          return (
            <DropdownMenuItem
              key={level}
              onSelect={() => onChange(level)}
              className="justify-between"
            >
              <span className="inline-flex items-center gap-2">
                <Flag className={cn('h-3.5 w-3.5', itemMeta.textClass)} />
                <span>{itemMeta.label}</span>
              </span>
              <span className="font-mono text-xs text-content-muted">{itemMeta.shortLabel}</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
