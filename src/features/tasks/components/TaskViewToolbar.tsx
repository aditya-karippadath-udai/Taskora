import {
  ArrowDownAZ,
  ArrowUpAZ,
  CheckSquare,
  Filter,
  FolderKanban,
  Kanban,
  Layers,
  List,
  Table2,
  Tag,
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Button} from '@/components/ui/button';
import {IconButton} from '@/components/ui/icon-button';
import {PageCustomizationPopover} from '@/features/tasks/components/PageCustomizationPopover';
import type {
  BoardGroupMode,
  PriorityFilter,
  TaskGroupBy,
  TaskSortField,
  ViewMode,
} from '@/features/tasks/types/task';
import type {Project} from '@/features/projects/types/project';
import type {Label} from '@/features/labels/types/label';
import {useViewPreferencesStore} from '@/stores/viewPreferencesStore';
import {createDefaultViewPreferences} from '@/features/workspace/services/webWorkspaceStorage';
import {useSelectionStore} from '@/stores/selectionStore';
import {cn} from '@/utils/cn';

export interface TaskViewToolbarProps {
  scopeKey: string;
  taskIds?: string[];
  showViewModes?: boolean;
  showGroupSelector?: boolean;
  showCompletedToggle?: boolean;
  priorityFilter?: PriorityFilter;
  onPriorityFilterChange?: (value: PriorityFilter) => void;
  projectFilter?: string;
  onProjectFilterChange?: (projectId: string) => void;
  projects?: Project[];
  labelFilter?: string;
  onLabelFilterChange?: (labelId: string) => void;
  labels?: Label[];
  boardGroupMode?: BoardGroupMode;
  onBoardGroupModeChange?: (mode: BoardGroupMode) => void;
  showSelectAll?: boolean;
}

export function TaskViewToolbar({
  scopeKey,
  taskIds = [],
  showViewModes = true,
  showGroupSelector = true,
  showCompletedToggle = true,
  priorityFilter,
  onPriorityFilterChange,
  projectFilter,
  onProjectFilterChange,
  projects = [],
  labelFilter,
  onLabelFilterChange,
  labels = [],
  boardGroupMode = 'status',
  onBoardGroupModeChange,
  showSelectAll = true,
}: TaskViewToolbarProps) {
  const prefs = useViewPreferencesStore(
    (state) => state.prefsByScope[scopeKey] ?? createDefaultViewPreferences(scopeKey),
  );
  const updatePreferences = useViewPreferencesStore((state) => state.updatePreferences);

  const selectedTaskIds = useSelectionStore((state) => state.selectedTaskIds);
  const selectionScope = useSelectionStore((state) => state.selectionScope);
  const selectAllInScope = useSelectionStore((state) => state.selectAllInScope);
  const clearSelection = useSelectionStore((state) => state.clearSelection);

  const activeSelectedCount = selectionScope === scopeKey ? selectedTaskIds.length : 0;
  const allSelected = taskIds.length > 0 && activeSelectedCount === taskIds.length;

  const handleToggleSelectAll = () => {
    if (allSelected || activeSelectedCount > 0) {
      clearSelection();
    } else if (taskIds.length > 0) {
      selectAllInScope(taskIds, scopeKey);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-card px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        {showViewModes && (
          <>
            <div
              className="inline-flex items-center rounded-md border border-border-default bg-surface-secondary/50 p-0.5"
              role="group"
              aria-label="View mode"
            >
              {(
                [
                  {mode: 'list', label: 'List', Icon: List},
                  {mode: 'board', label: 'Board', Icon: Kanban},
                  {mode: 'table', label: 'Table', Icon: Table2},
                ] as const
              ).map(({mode, label, Icon}) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void updatePreferences(scopeKey, {viewMode: mode as ViewMode})}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    prefs.viewMode === mode
                      ? 'bg-surface-card text-content-main shadow-(--shadow-subtle)'
                      : 'text-content-secondary hover:text-content-main',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <span className="hidden h-4 w-px bg-border-subtle sm:inline-block" aria-hidden="true" />
          </>
        )}

        {/* Sort */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-content-muted whitespace-nowrap">Sort:</span>
          <Select
            value={prefs.sortBy}
            onValueChange={(val) =>
              void updatePreferences(scopeKey, {sortBy: val as TaskSortField})
            }
          >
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
            label={prefs.sortDirection === 'asc' ? 'Sort ascending' : 'Sort descending'}
            size="sm"
            variant="subtle"
            onClick={() =>
              void updatePreferences(scopeKey, {
                sortDirection: prefs.sortDirection === 'asc' ? 'desc' : 'asc',
              })
            }
          >
            {prefs.sortDirection === 'asc' ? (
              <ArrowUpAZ className="h-3.5 w-3.5" />
            ) : (
              <ArrowDownAZ className="h-3.5 w-3.5" />
            )}
          </IconButton>
        </div>

        {/* Group By */}
        {showGroupSelector && prefs.viewMode === 'list' && (
          <>
            <span className="hidden h-4 w-px bg-border-subtle sm:inline-block" aria-hidden="true" />
            <div className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
              <span className="text-xs text-content-muted whitespace-nowrap">Group:</span>
              <Select
                value={prefs.groupBy}
                onValueChange={(val) =>
                  void updatePreferences(scopeKey, {groupBy: val as TaskGroupBy})
                }
              >
                <SelectTrigger className="h-8 w-32 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No Grouping</SelectItem>
                  <SelectItem value="priority">Priority</SelectItem>
                  <SelectItem value="due_date">Due Date</SelectItem>
                  <SelectItem value="status">Status</SelectItem>
                  <SelectItem value="project">Project</SelectItem>
                  <SelectItem value="label">Label</SelectItem>
                  <SelectItem value="created_at">Created Date</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </>
        )}

        {/* Board Column Grouping */}
        {prefs.viewMode === 'board' && onBoardGroupModeChange && (
          <>
            <span className="hidden h-4 w-px bg-border-subtle sm:inline-block" aria-hidden="true" />
            <div className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
              <span className="text-xs text-content-muted whitespace-nowrap">Columns:</span>
              <Select
                value={boardGroupMode}
                onValueChange={(val) => onBoardGroupModeChange(val as BoardGroupMode)}
              >
                <SelectTrigger className="h-8 w-28 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="status">Status</SelectItem>
                  <SelectItem value="priority">Priority</SelectItem>
                  <SelectItem value="due_date">Due Date</SelectItem>
                  <SelectItem value="project">Project</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </>
        )}

        {/* Priority Filter */}
        {priorityFilter !== undefined && onPriorityFilterChange && (
          <>
            <span className="hidden h-4 w-px bg-border-subtle sm:inline-block" aria-hidden="true" />
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
              <Select
                value={String(priorityFilter)}
                onValueChange={(val) =>
                  onPriorityFilterChange(val === 'all' ? 'all' : (Number(val) as 1 | 2 | 3 | 4))
                }
              >
                <SelectTrigger className="h-8 w-28 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Priorities</SelectItem>
                  <SelectItem value="1">P1 · Urgent</SelectItem>
                  <SelectItem value="2">P2 · High</SelectItem>
                  <SelectItem value="3">P3 · Medium</SelectItem>
                  <SelectItem value="4">P4 · Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </>
        )}

        {/* Project Filter */}
        {projectFilter !== undefined && onProjectFilterChange && (
          <div className="flex items-center gap-1.5">
            <FolderKanban className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
            <Select value={projectFilter} onValueChange={onProjectFilterChange}>
              <SelectTrigger className="h-8 w-32 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects</SelectItem>
                <SelectItem value="__inbox__">Inbox</SelectItem>
                {projects
                  .filter((p) => !p.isArchived)
                  .map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Label Filter */}
        {labelFilter !== undefined && onLabelFilterChange && (
          <div className="flex items-center gap-1.5">
            <Tag className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
            <Select value={labelFilter} onValueChange={onLabelFilterChange}>
              <SelectTrigger className="h-8 w-32 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Labels</SelectItem>
                {labels.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1.5">
        {showSelectAll && taskIds.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant={activeSelectedCount > 0 ? 'primary' : 'ghost'}
            onClick={handleToggleSelectAll}
            className="h-8 gap-1.5 text-xs"
          >
            <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{activeSelectedCount > 0 ? `Selected (${activeSelectedCount})` : 'Select'}</span>
          </Button>
        )}

        <PageCustomizationPopover scopeKey={scopeKey} showCompletedToggle={showCompletedToggle} />
      </div>
    </div>
  );
}
