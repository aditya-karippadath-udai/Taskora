import {ArrowDownAZ, ArrowUpAZ, Filter, Layers} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {IconButton} from '@/components/ui/icon-button';
import type {
  PriorityFilter,
  SortDirection,
  TaskGroupBy,
  TaskSortField,
} from '@/features/tasks/types/task';

export interface TaskOrganizationBarProps {
  sortBy: TaskSortField;
  sortDirection: SortDirection;
  groupBy: TaskGroupBy;
  priorityFilter: PriorityFilter;
  onSortByChange: (value: TaskSortField) => void;
  onSortDirectionToggle: () => void;
  onGroupByChange: (value: TaskGroupBy) => void;
  onPriorityFilterChange: (value: PriorityFilter) => void;
}

export function TaskOrganizationBar({
  sortBy,
  sortDirection,
  groupBy,
  priorityFilter,
  onSortByChange,
  onSortDirectionToggle,
  onGroupByChange,
  onPriorityFilterChange,
}: TaskOrganizationBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-surface-card px-3 py-2">
      {/* Sort By */}
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-content-muted whitespace-nowrap">Sort:</span>
        <Select value={sortBy} onValueChange={(val) => onSortByChange(val as TaskSortField)}>
          <SelectTrigger className="h-8 w-36 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="manual">Manual Order</SelectItem>
            <SelectItem value="priority">Priority</SelectItem>
            <SelectItem value="due_date">Due Date</SelectItem>
            <SelectItem value="created_at">Created Date</SelectItem>
            <SelectItem value="updated_at">Recently Updated</SelectItem>
            <SelectItem value="title">Alphabetical</SelectItem>
            <SelectItem value="project">Project</SelectItem>
            <SelectItem value="status">Status</SelectItem>
          </SelectContent>
        </Select>
        <IconButton
          label={sortDirection === 'asc' ? 'Sort ascending' : 'Sort descending'}
          size="sm"
          variant="subtle"
          onClick={onSortDirectionToggle}
        >
          {sortDirection === 'asc' ? (
            <ArrowUpAZ className="h-3.5 w-3.5" />
          ) : (
            <ArrowDownAZ className="h-3.5 w-3.5" />
          )}
        </IconButton>
      </div>

      <span className="hidden h-4 w-px bg-border-subtle sm:inline-block" aria-hidden="true" />

      {/* Group By */}
      <div className="flex items-center gap-1.5">
        <Layers className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
        <span className="text-xs text-content-muted whitespace-nowrap">Group:</span>
        <Select value={groupBy} onValueChange={(val) => onGroupByChange(val as TaskGroupBy)}>
          <SelectTrigger className="h-8 w-34 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No Grouping</SelectItem>
            <SelectItem value="priority">Priority</SelectItem>
            <SelectItem value="due_date">Due Date</SelectItem>
            <SelectItem value="status">Status</SelectItem>
            <SelectItem value="project">Project</SelectItem>
            <SelectItem value="section">Section</SelectItem>
            <SelectItem value="label">Label</SelectItem>
            <SelectItem value="created_at">Created Date</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <span className="hidden h-4 w-px bg-border-subtle sm:inline-block" aria-hidden="true" />

      {/* Priority Filter */}
      <div className="flex items-center gap-1.5">
        <Filter className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
        <span className="text-xs text-content-muted whitespace-nowrap">Priority:</span>
        <Select
          value={String(priorityFilter)}
          onValueChange={(val) =>
            onPriorityFilterChange(val === 'all' ? 'all' : (Number(val) as 1 | 2 | 3 | 4))
          }
        >
          <SelectTrigger className="h-8 w-30 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Levels</SelectItem>
            <SelectItem value="1">P1 · Urgent</SelectItem>
            <SelectItem value="2">P2 · High</SelectItem>
            <SelectItem value="3">P3 · Medium</SelectItem>
            <SelectItem value="4">P4 · Low</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
