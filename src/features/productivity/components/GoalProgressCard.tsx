import {Copy, History, MoreHorizontal, Pause, Pencil, Play, RotateCcw, Trash2} from 'lucide-react';
import {Badge, type BadgeProps} from '@/components/ui/badge';
import {Card, CardContent} from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {IconButton} from '@/components/ui/icon-button';
import type {GoalStatus, GoalWithProgress} from '@/features/productivity/types/goals';
import {cn} from '@/utils/cn';

interface GoalProgressCardProps {
  item: GoalWithProgress;
  compact?: boolean;
  onEdit?: (item: GoalWithProgress) => void;
  onViewHistory?: (item: GoalWithProgress) => void;
  onPauseToggle?: (item: GoalWithProgress) => void;
  onDuplicate?: (item: GoalWithProgress) => void;
  onResetPeriod?: (item: GoalWithProgress) => void;
  onDelete?: (item: GoalWithProgress) => void;
}

const STATUS_META: Record<
  GoalStatus,
  {label: string; variant: BadgeProps['variant']; barClass: string}
> = {
  in_progress: {
    label: 'In Progress',
    variant: 'primary',
    barClass: 'bg-accent-primary',
  },
  completed: {
    label: 'Completed',
    variant: 'success',
    barClass: 'bg-accent-secondary',
  },
  at_risk: {
    label: 'At Risk',
    variant: 'warning',
    barClass: 'bg-status-warning',
  },
  missed: {
    label: 'Missed',
    variant: 'danger',
    barClass: 'bg-status-danger',
  },
  paused: {
    label: 'Paused',
    variant: 'neutral',
    barClass: 'bg-content-muted',
  },
};

const GOAL_TYPE_LABELS: Record<string, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  project: 'Project',
  completion_rate: 'Completion Rate',
};

export function GoalProgressCard({
  item,
  compact = false,
  onEdit,
  onViewHistory,
  onPauseToggle,
  onDuplicate,
  onResetPeriod,
  onDelete,
}: GoalProgressCardProps) {
  const {goal} = item;
  const meta = STATUS_META[item.status] ?? STATUS_META.in_progress;
  const isPercentMetric =
    goal.metricType === 'project_completion' || goal.metricType === 'completion_rate';
  const unitSuffix = isPercentMetric ? '%' : ' tasks';
  const clampedPercent = Math.min(100, Math.max(0, item.completionPercentage));

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-semibold text-content-main truncate">
                {goal.name}
              </h3>
              <Badge variant={meta.variant}>{meta.label}</Badge>
            </div>
            <p className="text-xs text-content-muted">
              {GOAL_TYPE_LABELS[goal.goalType] ?? goal.goalType}
              {goal.projectName ? ` · ${goal.projectName}` : ''}
              {` · ${item.periodLabel}`}
            </p>
          </div>

          {(onEdit ||
            onViewHistory ||
            onPauseToggle ||
            onDuplicate ||
            onResetPeriod ||
            onDelete) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconButton label={`Actions for ${goal.name}`} size="sm">
                  <MoreHorizontal className="h-4 w-4" />
                </IconButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {onEdit && (
                  <DropdownMenuItem onSelect={() => onEdit(item)}>
                    <Pencil className="h-3.5 w-3.5 text-content-secondary" />
                    Edit Goal
                  </DropdownMenuItem>
                )}
                {onViewHistory && (
                  <DropdownMenuItem onSelect={() => onViewHistory(item)}>
                    <History className="h-3.5 w-3.5 text-content-secondary" />
                    View History
                  </DropdownMenuItem>
                )}
                {onPauseToggle && (
                  <DropdownMenuItem onSelect={() => onPauseToggle(item)}>
                    {goal.isPaused ? (
                      <>
                        <Play className="h-3.5 w-3.5 text-accent-secondary" />
                        Resume Goal
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5 text-content-secondary" />
                        Pause Goal
                      </>
                    )}
                  </DropdownMenuItem>
                )}
                {onDuplicate && (
                  <DropdownMenuItem onSelect={() => onDuplicate(item)}>
                    <Copy className="h-3.5 w-3.5 text-content-secondary" />
                    Duplicate Goal
                  </DropdownMenuItem>
                )}
                {onResetPeriod && (
                  <DropdownMenuItem onSelect={() => onResetPeriod(item)}>
                    <RotateCcw className="h-3.5 w-3.5 text-content-secondary" />
                    Reset Current Period
                  </DropdownMenuItem>
                )}
                {onDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-status-danger focus:text-status-danger"
                      onSelect={() => onDelete(item)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Goal
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {/* Progress Track */}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="font-mono font-medium text-content-main tabular-nums">
              {item.actualValue} / {item.targetValue}
              {unitSuffix}
            </span>
            <span className="font-mono text-content-secondary tabular-nums">
              {item.completionPercentage}%
              {!item.isCompleted && item.remainingValue > 0 && (
                <span className="text-content-muted ml-1.5">
                  ({item.remainingValue}
                  {isPercentMetric ? '%' : ''} left)
                </span>
              )}
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-secondary">
            <div
              className={cn('h-full rounded-full transition-all duration-300', meta.barClass)}
              style={{width: `${clampedPercent}%`}}
            />
          </div>
        </div>

        {!compact && (
          <p className="text-xs leading-relaxed text-content-secondary">{item.explanation}</p>
        )}
      </CardContent>
    </Card>
  );
}
